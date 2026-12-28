"""Check collaboration state transfer without touching accounts or production."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def member(browser, url):
    page = browser.new_page()
    page.set_default_timeout(6000)
    page.add_init_script("""window.cloud = {
        count: 0,
        register(adapter) { this.adapter = adapter },
        changed() { this.count++ }
    }""")
    page.route("**/cloud.js", lambda r: r.fulfill(body="", content_type="text/javascript"))
    page.goto(url)
    page.evaluate("cloud.adapter.refresh()")
    return page


def transfer(source, target):
    state = source.evaluate("cloud.adapter.read()")
    count = target.evaluate("cloud.count")
    target.evaluate("""async s => {
        await cloud.adapter.write(s)
        await cloud.adapter.refresh()
    }""", state)
    assert target.evaluate("cloud.count") == count, "Remote edits should not echo"


def test_adapter(browser, url):
    a = member(browser, url)
    b = member(browser, url)
    a.get_by_label("Option A name").fill("First client")
    a.get_by_label("Budget ceiling").fill("460")
    assert a.evaluate("cloud.count") >= 2
    transfer(a, b)
    expect(b.get_by_label("Option A name")).to_have_value("First client")
    expect(b.get_by_label("Budget ceiling")).to_have_value("460")
    b.get_by_role("button", name="Lock prediction").click()
    b.get_by_role("button", name="Choose A").click()
    b.get_by_role("button", name="Teach this choice").click()
    b.get_by_role("button", name="Add note").click()
    b.locator("dialog textarea").fill("<b>Team note</b>")
    b.get_by_role("button", name="Save note").click()
    expect(b.locator("dialog")).not_to_be_visible()
    transfer(b, a)
    a.get_by_role("button", name="Journal").click()
    a.locator(".entry").click()
    expect(a.locator("#reveal")).to_contain_text("<b>Team note</b>")
    expect(a.get_by_role("button", name="Withdraw lesson")).to_be_visible()
    a.get_by_role("button", name="Planner").click()
    a.locator("#more").click()
    a.get_by_label("Option row 3").fill("Outsource")
    a.get_by_label("Weight 2").fill("")
    transfer(a, b)
    b.get_by_role("button", name="Planner").click()
    expect(b.get_by_label("Weight 2")).to_have_value("")
    expect(b.get_by_label("Option row 3")).to_have_value("Outsource")
    assert b.evaluate("""async () => {
        const clean=await cloud.adapter.read()
        for (const change of [
            s=>s.rows[0].model_version='<b>',
            s=>s.rows[0].forecast.model='Other',
            s=>s.rows[0].pair.a.cost='invalid',
            s=>s.plans.projects.rows[0][1]='invalid',
            s=>s.drafts.other={}
        ]) {
            const copy=structuredClone(clean)
            change(copy)
            try {await cloud.adapter.write(copy);return false} catch {}
            if(JSON.stringify(clean)!==JSON.stringify(await cloud.adapter.read()))return false
        }
        return true
    }""")
    b.evaluate("cloud.adapter.write(null)")
    b.evaluate("cloud.adapter.refresh()")
    expect(b.locator(".candidate")).to_have_count(2)
    b.get_by_role("button", name="Journal").click()
    expect(b.locator(".entry")).to_have_count(0)


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory="_site")) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch()
                test_adapter(browser, f"http://127.0.0.1:{server.server_port}/")
                browser.close()
        finally:
            server.shutdown()
    print("Tradeoff Lab adapter passed")
