"""Check all upper-level contents, level search, history and mobile chapter navigation."""
import json
import os
import subprocess

from playwright.sync_api import expect, sync_playwright


base = os.getenv("KOTO_URL", "http://127.0.0.1:4173/")
units = json.loads(subprocess.check_output([
    "node", "--input-type=module", "-e",
    """import {units} from './src/grove/course.ts';
       console.log(JSON.stringify(units.filter(u=>['N1','N2'].includes(u.level))))"""
]))


def button(name):
    return page.get_by_role("button", name=name, exact=True)


def fits():
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), page.url
    assert not page.evaluate("""Array.from(document.querySelectorAll('.trail-step, .syllabus-index button'))
        .some(el=>el.scrollWidth>el.clientWidth+2)"""), page.url


with sync_playwright() as pw:
    engine = getattr(pw, os.getenv("KOTO_ENGINE", "chromium"))
    browser = engine.launch(executable_path=os.getenv("KOTO_BINARY", engine.executable_path))
    errors = []
    page = browser.new_page(locale="zh-CN", reduced_motion="reduce")
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("response", lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    page.set_default_timeout(20000)
    page.goto(base + "#path/N1",wait_until="domcontentloaded",timeout=60000)
    expect(page.locator(".syllabus-index h3")).to_have_count(3)
    search = page.locator(".syllabus input[type=search]")
    choices = page.locator(".syllabus-compact select")
    for level in ("N1","N2"):
        page.locator(".trail-levels a", has_text=level).click()
        group=[u for u in units if u["level"]==level]
        expect(page.locator(".syllabus-index button")).to_have_count(len(group))
        for i,unit in enumerate(group):
            page.set_viewport_size({"width":[1365,320,963,390,740,1060][i%6],"height":770})
            if choices.is_visible():
                choices.select_option(value=unit["points"][0][0])
            else:
                page.locator(".syllabus-index button").nth(i).click()
            expect(page.locator(".trail-list h2")).to_have_text(unit["title"])
            expect(page.locator("a.trail-step")).to_have_count(len(unit["points"])+2)
            for point in unit["points"]:
                expect(page.locator(f'a[href="#path/{level}/{point[0]}"].trail-step')).to_have_count(1)
            fits()
        expect(button("下一单元")).to_be_disabled()
        button("上一单元").click()
        expect(page.locator(".trail-list h2")).to_have_text(group[-2]["title"])
        button("下一单元").click()
        button("综合听读").click()
        expect(page.locator(".trail-step")).to_have_count(len(group))
        button("双文对读").click()
        expect(page.locator(".trail-step")).to_have_count(len(group))
        search.fill("zzzz")
        expect(page.locator(".trail-step")).to_have_count(0)
        button("回到单元目录").click()
        expect(page.locator(".trail-list h2")).to_have_text(group[-1]["title"])
        page.set_viewport_size({"width":360,"height":800})
        term,target=("シンジュ","pearls") if level=="N1" else ("見込みだ","forecast")
        search.fill(term)
        selected=page.locator(f'a.trail-step[href="#path/{level}/{target}"]')
        expect(selected).to_have_count(1)
        if level=="N1":
            expect(selected.locator("em")).to_contain_text("真珠")
        selected.click()
        page.locator(".trail-lesson h1").wait_for()
        page.go_back()
        expect(search).to_have_value(term)
        expect(selected).to_be_focused()
        fits()
        search.fill("")
        expect(page.locator(".trail-list h2")).to_have_text(group[-1]["title"])
        page.locator(".trail-step").first.click()
        page.locator(".trail-chapter a").first.click()
        expect(page.locator(".trail-list h2")).to_have_text(group[-1]["title"])
        expect(choices).to_be_in_viewport()
        fits()
        print(level, len(group), "units, mobile and desktop, search, reading filters and back navigation OK",flush=True)
    assert not errors, errors[:4]
    browser.close()
