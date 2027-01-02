"""Navigate the lesson deck in a real browser. No generated words enter the test pool."""
import json
import os
import re
import subprocess
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base = os.getenv("KOTO_URL", "http://127.0.0.1:4173/")
complete = os.getenv("KOTO_COMPLETE") == "1"
profile = "JSON.parse(localStorage.kotonoha_atelier_profile_v1)"
sketches = json.loads(subprocess.check_output([
    "node", "--input-type=module", "-e",
    "import {sketches} from './src/grove/sketches.ts';console.log(JSON.stringify(sketches))"
]))
data = Path("src/data")
voice = json.loads((data / "speech.json").read_bytes())
for chunk in (data / "extraSpeech").glob("*.json"):
    voice.update(json.loads(chunk.read_bytes()))
stories = json.loads((data / "sketchSpeech.json").read_bytes())
lex = {}
for path in Path("public/lexicon").glob("deck-N*.json"):
    lex.update({row[0]: row for row in json.loads(path.read_bytes())})


def button(name):
    return page.get_by_role("button", name=name, exact=True)


def fits():
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), page.url


def heard(track, rate=1):
    page.wait_for_function("sounds.length > 0")
    src, actual = page.evaluate("sounds.shift()")
    assert track in src and abs(rate - actual) < .01, (src, track, actual)
    return src


def trace(key, answer):
    page.wait_for_function("([key,answer])=>" + profile + ".traces[key]?.answer===answer", arg=[key, answer])


def open_lesson(sketch):
    target = "#path/"+sketch["level"]+"/words/"+sketch["id"]
    page.goto(base+target, wait_until="domcontentloaded")
    expect(page.locator(".word-heading h1")).to_have_text(sketch["title"])
    fits()


def prepared(sketch, first=False):
    for i, (uid, meaning, ja, zh, *_) in enumerate(sketch["lines"]):
        definition = page.locator(".word-current .word-definition").first
        expect(definition.locator(".word-title b")).to_have_text(lex[uid][1])
        expect(definition).to_contain_text(zh)
        expect(definition).to_contain_text(meaning)
        expect(button("开始听辨")).to_have_count(0)
        expect(button("放回句中")).to_have_count(0)
        expect(page.locator(".word-options")).to_have_count(0)
        fits()
        button("听读音").click()
        heard(voice[lex[uid][2]])
        if first and i == 0:
            button("加入复习").click()
            expect(button("已加入复习")).to_be_disabled()
            assert page.evaluate(profile + ".savedWords['dict-"+uid+"'].translation") == zh
        button("听例句").click()
        heard(stories[re.sub(r"\[.*?]", "", ja)])
        page.locator(".word-actions button").first.click()
        if first and i == 2:
            page.reload(wait_until="domcontentloaded")
            expect(page.locator(".word-current")).to_be_visible()
    expect(button("开始听辨")).to_have_count(1)
    expect(button("放回句中")).to_have_count(1)


def test_audio(sketch, miss_first):
    terms = {lex[uid][1]: uid for uid, *_ in sketch["lines"]}
    seen = set()
    count = len(terms) if miss_first else 1
    mistake = None
    for i in range(count):
        button("看假名").click()
        reading = page.locator(".word-sound b").first.inner_text()
        target = next(uid for uid in terms.values() if lex[uid][2] == reading)
        assert target not in seen
        seen.add(target)
        heard(voice[reading])
        choices = page.locator(".word-options button")
        labels = choices.locator("b").all_inner_texts()
        assert len(set(labels)) == 3 and set(labels) <= set(terms)
        pick = labels.index(lex[target][1])
        wrong = miss_first and i == 0
        key = "term-"+sketch["level"].lower()+"-"+target
        if wrong:
            mistake = target
            pick = (pick+1) % 3
        choices.nth(pick).click()
        trace(key, -1 if wrong else 1)
        expect(page.locator(".word-options .correct b")).to_have_text(lex[target][1])
        fits()
        button("下一词" if i+1 < count else "看这一组的结果").click()
    return mistake or seen.pop()


def test_gaps(sketch):
    lines = {zh: surface[0] if surface else lex[uid][1] for uid, _, _, zh, *surface in sketch["lines"]}
    button("放回句中").click()
    for i in range(6):
        gap = page.locator(".word-gap")
        target = lines.pop(gap.locator("p").inner_text())
        expect(gap.locator("blockquote")).to_contain_text("＿＿＿")
        choices = page.locator(".word-options button")
        answers = choices.locator("b").all_inner_texts()
        index = answers.index(target)
        choices.nth((index+1)%3 if i==0 else index).click()
        expect(page.locator(".word-options .correct b")).to_have_text(target)
        button("下一词" if i < 5 else "看这一组的结果").click()
    expect(page.locator(".word-miss")).to_have_count(1)
    button("重填错句 · 1").click()
    expect(page.locator(".word-attempt")).to_contain_text("1 / 1")
    page.locator(".word-options button").first.click()
    button("看这一组的结果").click()


with sync_playwright() as pw:
    engine = getattr(pw, os.getenv("KOTO_ENGINE", "chromium"))
    browser = engine.launch(executable_path=os.getenv("KOTO_BINARY", engine.executable_path))
    page = browser.new_page(viewport={"width":360,"height":780}, reduced_motion="reduce", locale="zh-CN")
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("response", lambda r: errors.append((r.status,r.url)) if r.status >= 400 else None)
    page.set_default_timeout(18000)
    page.add_init_script("""
      window.sounds=[];
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){
        this.addEventListener('playing',()=>sounds.push([this.src,this.playbackRate]),{once:true});
        return play.call(this);
      };
      addEventListener('speech-unavailable',()=>sounds.push(['missing',0]));
    """)
    lesson = next(s for s in sketches if s["id"]=="parting")
    page.goto(base+"#path/N1", wait_until="domcontentloaded")
    page.locator("a.trail-word-course").click()
    button("六词小景").click()
    expect(page.locator(".word-set")).to_have_count(8)
    search = page.get_by_role("searchbox")
    search.fill("夕暮れ")
    expect(page.locator(".word-set")).to_have_count(1)
    page.locator(".word-set").click()
    prepared(lesson, True)
    button("开始听辨").click()
    missed = test_audio(lesson, True)
    expect(button("只练错词 · 1")).to_be_visible()
    page.locator(".trail-chapter a").first.click()
    button("待重听 1").click()
    expect(page.locator(".word-set")).to_have_count(1)
    page.locator(".word-set").click()
    button("只练错词 · 1").click()
    assert test_audio(lesson, False) == missed
    expect(page.locator(".word-current h2")).to_contain_text("都听对了")
    test_gaps(lesson)
    button("切换语速").click()
    button("连听小景").click()
    for line in lesson["lines"]:
        heard(stories[re.sub(r"\[.*?]", "", line[2])],.75)
    button("连听小景").wait_for()
    page.locator(".word-story a").click()
    expect(page.locator(".trail-lines")).to_be_visible()
    print("OK six terms, restore, listen, retry, insert, save, full story and related reading")
    remaining = [s for s in sketches if s != lesson and (complete or s["id"]=="power")]
    for i, s in enumerate(remaining):
        page.set_viewport_size({"width":[320,375,740,1280][i%4], "height":780})
        open_lesson(s)
        prepared(s)
        print("OK",s["level"],s["id"])
    page.goto(base+"#path/N5/words",wait_until="domcontentloaded")
    page.locator(".word-set").nth(4).click()
    expect(page.locator(".word-example")).to_have_count(0)
    expect(page.locator(".word-current")).to_be_visible()
    fits()
    for _ in range(page.locator(".word-roll button").count()):
        page.locator(".word-actions button").first.click()
    expect(button("开始听辨")).to_be_visible()
    expect(button("放回句中")).to_have_count(0)
    button("开始听辨").click()
    expect(page.locator(".word-options button")).to_have_count(3)
    fits()
    browser.close()
    assert not errors, errors[:5]
    print("OK",len(remaining)+1,"themed sets and an unthemed group")
