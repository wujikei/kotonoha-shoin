"""Simulate a stale GitHub Pages tab on a production build, with and without a new edition."""
import os
import re
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

site = os.getenv("KOTO_URL", "http://127.0.0.1:4173/")
old, current = "a" * 40, "b" * 40


def exercise(browser, entry=False, newer=True):
    page = browser.new_page(viewport={"width": 390, "height": 848})
    openings = []
    checks = []
    blocked = []

    def serve(route):
        request = route.request
        url = urlsplit(request.url)
        if request.resource_type == "document":
            openings.append(parse_qs(url.query))
            response = route.fetch()
            revision = old if len(openings) == 1 else current
            html = response.text().replace("<head>", f'<head><meta name="shoin-edition" content="{revision}">')
            route.fulfill(response=response, body=html)
        elif url.path == "/edition.txt":
            checks.append(url.query)
            route.fulfill(status=200, body=current if newer else old)
        elif (len(openings) == 1 and re.fullmatch(r"/assets/" + ("index" if entry else "KanaStudio") + r"-[\w-]+\.js", url.path)):
            blocked.append(url.path)
            route.fulfill(status=404, body="Missing")
        else:
            route.continue_()

    page.route("**/*", serve)
    page.goto(site + "?from=study#kana", wait_until="commit")
    if not newer:
        retry = page.get_by_role("button", name="重新打开这一页")
        expect(retry).to_be_visible()
        expect(page.locator("header .wordmark")).to_be_visible()
        page.wait_for_timeout(350)
        assert checks and len(openings) == 1
        retry.click()
    expect(page.locator(".kana-grid button")).to_have_count(46, timeout=15000)
    assert blocked and len(checks) == 1 and len(openings) == 2, (blocked, checks, openings)
    assert openings[1].get("from") == ["study"] and page.url.endswith("#kana")
    assert openings[1].get("edition") == ([current] if newer else None)
    print("OK", "entry" if entry else "lesson chunk", "upgrade" if newer else "manual retry", page.url)
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=pw.chromium.executable_path)
    exercise(browser, entry=True)
    exercise(browser)
    exercise(browser, newer=False)
    browser.close()
