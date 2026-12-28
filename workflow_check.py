"""Exercise the Planner workflow against a disposable static demo."""
import json
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory="_site")) as server, sync_playwright() as p:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = p.chromium.launch()
    page = browser.new_page()
    page.set_default_timeout(9000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    url = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith("http") else f"http://127.0.0.1:{server.server_port}/"
    page.goto(url)
    page.get_by_role("button", name="Planner", exact=True).click()
    page.wait_for_selector(".work")
    page.evaluate("document.fonts.ready")
    for width in (320, 390, 768, 1024, 1366):
        page.set_viewport_size({"width": width, "height": 900})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        if "--capture" in sys.argv and width in (390, 1366):
            page.screenshot(path=f"_site/check{width}.png")
    page.locator("#more").click()
    page.get_by_label("Option row 3").fill("New idea")
    page.get_by_label("Hours row 3").fill("5")
    page.get_by_label("Maximum hours").fill("10")
    expect(page.locator("#ranking h2")).to_have_text("New idea leads")
    page.get_by_label("Maximum hours").fill("1")
    expect(page.locator(".scoreline")).to_have_count(0)
    page.get_by_label("Maximum hours").fill("10")
    with page.expect_download() as saved:
        page.locator("#store").click()
    page.reload()
    page.get_by_role("button", name="Planner", exact=True).click()
    page.once("dialog", lambda d: d.accept())
    page.locator(".upload input").set_input_files(saved.value.path())
    expect(page.locator("#ranking h2")).to_have_text("New idea leads")
    with page.expect_download() as choice:
        page.locator(".scoreline button").click()
    assert json.loads(choice.value.path().read_bytes())["selected"] == "New idea"
    assert not errors, errors
    print("Planner passed", url)
    browser.close()
    server.shutdown()
