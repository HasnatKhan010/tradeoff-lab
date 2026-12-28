"""Exercise a fresh in-memory demo tab. Never run against a personal journal."""
import sys
import os
import tempfile
import subprocess
import socket
import time
import urllib.request
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def scratch_server():
    with tempfile.TemporaryDirectory() as root, socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        sock.close()
        url = f"http://127.0.0.1:{port}/"
        process = subprocess.Popen([os.environ.get("LAB_PYTHON",sys.executable), "-m", "uvicorn",
                                    "app:app", "--port", str(port), "--log-level", "warning"],
                                   env=dict(os.environ, STUDIO_DB=root+"/test.sqlite3"))
        try:
            for _ in range(100):
                if process.poll() is not None:
                    raise RuntimeError("Scratch server stopped")
                try:
                    with urllib.request.urlopen(url, timeout=1):
                        break
                except OSError:
                    time.sleep(.2)
            else:
                raise RuntimeError("Scratch server failed to start")
            yield url
        finally:
            if process.poll() is None:
                process.terminate()
                process.wait()


def check(browser, url, width, local=False):
    page = browser.new_page(viewport={"width":width, "height":960})
    page.set_default_timeout(5500)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    assert page.evaluate("typeof window.demoApi === 'function'") != local
    button = lambda name: page.get_by_role("button", name=name, exact=True)
    context = page.get_by_label("Decision context")
    budget = page.get_by_label("Budget ceiling")
    expect(budget).to_have_value("350")
    page.evaluate("document.fonts.ready")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    if "--capture" in sys.argv and not local:
        page.screenshot(path=f"_site/home-{width}.png", full_page=True)
    for w in (320, 375, 620, 691, 768, 841, 960, 1024, width):
        page.set_viewport_size({"width":w, "height":960})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), w
    budget.fill("179")
    expect(page.get_by_text("Over budget")).to_have_count(2)
    budget.fill("180")
    expect(page.get_by_text("Over budget")).to_have_count(1)
    budget.fill("290")
    expect(page.get_by_text("Over budget")).to_have_count(0)
    button("Swap options").click()
    expect(page.get_by_label("Option A name")).to_have_value("Motion study")
    button("Swap options").click()
    context.select_option("courses")
    expect(page.get_by_label("Option A name")).to_have_value("Guided workshop")
    context.select_option("projects")
    expect(budget).to_have_value("290")
    for n in range(4):
        if n:
            button("New comparison").click()
        page.locator("input[type=file]").set_input_files("samples/evidence.json")
        expect(page.locator("#note")).to_contain_text("18 June")
        page.get_by_label("A Build time value").fill(str(24+n))
        expect(page.get_by_role("slider", name="A Build time")).to_have_value(str(24+n))
        button("Lock prediction").click()
        expect(page.locator("#reveal")).to_have_count(0)
        button("Choose B").click()
        expect(page.locator("#reveal")).to_contain_text("Forecast")
        if n == 3:
            with page.expect_download() as download:
                button("Export decision").click()
            assert "18 June" in download.value.path().read_text(encoding="utf8")
        button("Teach this choice").click()
        expect(button("Withdraw lesson")).to_be_visible()
    button("Add note").click()
    page.locator("textarea").fill("Borrowed equipment")
    button("Save note").click()
    expect(page.locator("#reveal")).to_contain_text("Borrowed equipment")
    button("Replay impact").click()
    expect(page.locator("#impact")).to_contain_text("Learning resources")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    if "--capture" in sys.argv and not local:
        page.locator("#reveal").screenshot(path=f"_site/replay-{width}.png")
    button("Explain near miss").click()
    expect(page.locator("#sensitivity")).to_contain_text("Near-miss")
    button("Model").click()
    expect(page.get_by_text("Personal model",exact=True)).to_be_visible()
    button("Review drift").click()
    expect(page.locator("#drift")).to_contain_text("earlier lessons")
    context.select_option("courses")
    expect(page.get_by_text("Fixed rule",exact=True)).to_be_visible()
    context.select_option("projects")
    button("Journal").click()
    page.locator(".entry").first.click()
    button("Withdraw lesson").click()
    expect(button("Teach this choice")).to_be_visible()
    button("Model").click()
    expect(page.get_by_text("Fixed rule",exact=True)).to_be_visible()
    button("New comparison").click()
    budget.fill("179")
    button("Lock prediction").click()
    button("Choose A").click()
    expect(page.locator("#reveal")).to_contain_text("Neither fits")
    expect(button("Teach this choice")).to_have_count(0)
    for choice in ("Tie","Skip"):
        button("New comparison").click()
        button("Lock prediction").click()
        button(choice).click()
        expect(page.locator("#reveal")).to_be_visible()
        expect(button("Teach this choice")).to_have_count(0)
        page.once("dialog", lambda dialog: dialog.accept())
        button("Delete trial").click()
        expect(page.locator(".entry")).to_have_count(5)
    page.reload()
    button("Journal").click()
    if local:
        expect(page.locator(".entry")).to_have_count(5)
    else:
        expect(page.locator(".empty")).to_be_visible()
    assert not errors, errors
    print("SQLite" if local else "Demo", width, "passed", flush=True)
    page.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1",0),partial(QuietHandler,directory="_site")) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        url = next((s for s in sys.argv if s.startswith("http")), f"http://127.0.0.1:{server.server_port}/")
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for width in (1366,390):
                check(browser,url,width)
            if "--local" in sys.argv:
                with scratch_server() as local_url:
                    check(browser,local_url,1280,local=True)
            browser.close()
        server.shutdown()
