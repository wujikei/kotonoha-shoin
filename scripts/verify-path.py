"""Walk the study rail through the UI, including a failed attempt and evidence-based replay."""
import json
import os
import re
import subprocess
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


url = os.getenv("KOTO_URL", "http://127.0.0.1:4173/")
all_lessons = os.getenv("KOTO_COMPLETE") == "1"
tracks = {}
for name in ["path", "seminar", "counterpoint"]:
    tracks.update(json.loads(Path(f"src/data/{name}Speech.json").read_bytes()))
units, readings = json.loads(subprocess.check_output([
    "node", "--input-type=module", "-e",
    """import {units} from './src/grove/course.ts';import {passages} from './src/grove/passages.ts';
       console.log(JSON.stringify([units,passages]))"""
]))


def button(text):
    return page.get_by_role("button", name=text, exact=True)


def fits():
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), page.url


def hear(line, rate=1):
    uri = "/oral/" + tracks[re.sub(r"\[.*?]", "", line)] + ".flac"
    page.wait_for_function("() => sounds.length>0")
    event = page.evaluate("sounds.shift()")
    assert event == [uri, rate], (event, line)


def trace(key, answer):
    page.wait_for_function("""([key,answer])=>{
        const v=JSON.parse(localStorage.kotonoha_atelier_profile_v1).traces[key];
        return v && v.answer===answer && v.seen;
    }""", arg=[key, answer])


def rail(level, chapter=None):
    page.goto(url + "#path/" + level, wait_until="domcontentloaded", timeout=60000)
    page.locator(".trail-hero").wait_for()
    expect(page.locator(".trail-levels a")).to_have_count(5)
    if chapter and level in ("N1", "N2"):
        selector = page.locator(".syllabus-compact select")
        if selector.is_visible():
            selector.select_option(value=chapter["points"][0][0])
        else:
            page.locator(".syllabus-index button", has_text=chapter["title"]).click()
        expect(page.locator(".trail-list h2")).to_have_text(chapter["title"])
    fits()


with sync_playwright() as pw:
    engine = getattr(pw, os.getenv("KOTO_ENGINE", "chromium"))
    browser = engine.launch(executable_path=os.getenv("KOTO_BINARY", engine.executable_path))
    page = browser.new_page(viewport={"width": 360, "height": 760}, reduced_motion="reduce", locale="zh-CN")
    page.set_default_timeout(21000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    page.add_init_script("""
        window.sounds=[];
        const play=HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play=function(){
          this.addEventListener("playing",()=>sounds.push([new URL(this.src).pathname,this.playbackRate]),{once:true});
          return play.call(this);
        };
        addEventListener('speech-unavailable',e=>sounds.push(['unavailable',e.detail]));
    """)
    pairs = passages = 0
    for unit in units:
        level = unit["level"]
        prefix = "#path/" + level + "/"
        for item, title, a, b, probe in unit["points"] if all_lessons else unit["points"][:1]:
            page.set_viewport_size({"width": [320, 390, 768, 1365][pairs % 4], "height": 810})
            rail(level,unit)
            page.locator(f'a.trail-step[href="{prefix}{item}"]').click()
            expect(page.locator(".trail-lesson h1")).to_have_text(title)
            preview = page.locator(".prep-preview .prep-terms button")
            expect(preview).to_have_count(len(probe[4]))
            for idx, (head, kana, gloss) in enumerate(probe[4]):
                expect(preview.nth(idx)).to_contain_text(head)
                expect(preview.nth(idx)).to_contain_text(gloss)
            expect(page.locator(".trail-choices")).to_have_count(0)
            fits()
            for j, example in enumerate([a, b]):
                card = page.locator(".trail-pair article").nth(j)
                expect(card.locator("h2")).to_have_text(example[0])
                expect(card.locator("a")).to_have_attribute("href", f"#tree/p:{item}:{j}")
                card.get_by_role("button", name="慢放" if j else "听例句", exact=True).click()
                hear(example[2], .74 if j else 1)
            button("准备好了，听一句新的").click()
            hear(probe[0])
            if not pairs:
                expect(page.locator(".trail-choices")).to_have_count(0)
                button(probe[2]).click()
                trace("path-"+item, -1)
                rail(level)
                page.get_by_role("button", name=re.compile("重看错题")).click()
                expect(page.locator(".trail-step")).to_have_count(1)
                page.locator(".trail-step").click()
                button("准备好了，听一句新的").click()
                hear(probe[0])
            button("看原句").click()
            button(probe[1]).click()
            expect(page.locator(".trail-answer")).to_contain_text(probe[3])
            trace("path-"+item, 1)
            pairs += 1
            fits()
        reading = next(r for r in readings if r["after"] == unit["points"][-1][0])
        rail(level,unit)
        page.locator(f'a.trail-step[href="{prefix}{reading["id"]}"]').click()
        expect(page.locator(".trail-lesson h1")).to_have_text(reading["title"])
        terms = page.locator(".prep-note .prep-terms button")
        expect(terms).to_have_count(len(reading["vocab"]))
        for idx, (head, kana, gloss, quote, note) in enumerate(reading["vocab"]):
            expect(terms.nth(idx)).to_have_text(head)
        expect(page.locator(".prep-quote")).to_contain_text(reading["vocab"][0][3])
        expect(page.locator(".trail-choices")).to_have_count(0)
        button("只听").click()
        expect(page.locator(".trail-row .grove-line")).to_have_count(0)
        if not passages:
            button("连听全文").click()
            for line, _ in reading["lines"]:
                hear(line)
            button("连听全文").wait_for()
        button("切换语速").click()
        button("对照").click()
        for n, (line, zh) in enumerate(reading["lines"]):
            expect(page.locator(".trail-row").nth(n)).to_contain_text(zh)
            button(f"听第{n+1}句").click()
            hear(line, .75)
        button("读过了，开始辨析").click()
        for n, (q, right, _, clue, why) in enumerate(reading["questions"]):
            question = page.locator(".trail-probe section").nth(n)
            expect(question).to_contain_text(q)
            question.get_by_role("button", name=right, exact=True).click()
            expect(question).to_contain_text(why)
            expect(page.locator(".trail-row").nth(clue)).to_have_class(re.compile(r"\bclue\b"))
            question.get_by_role("button", name=f"听依据 · 第 {clue+1} 句", exact=True).click()
            hear(reading["lines"][clue][0], .75)
        trace("read-"+reading["id"], 1)
        fits()
        passages += 1
        print(level, item, pairs, passages, flush=True)
    page.reload(wait_until="domcontentloaded")
    page.locator(".trail-lesson").wait_for()
    rail("N1")
    if all_lessons:
        expect(page.locator(".trail-hero .primary-action")).to_have_attribute("href", "#path/N1/applause")
    assert page.evaluate("Object.keys(JSON.parse(localStorage.kotonoha_atelier_profile_v1).traces).length") == pairs + passages
    assert not errors, errors[:4]
    print("OK", pairs, "pairs", passages, "passages, replay, retry, guidance and progress")
    browser.close()
