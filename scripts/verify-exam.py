"""Teach before testing, preserve an in-flight answer, and verify the actual recordings."""
import json
import os
import re
import subprocess
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base = os.getenv("KOTO_URL", "http://127.0.0.1:4173/")
complete = os.getenv("KOTO_COMPLETE") == "1"
profile = "JSON.parse(localStorage.kotonoha_atelier_profile_v1)"
questions, lessons, links = json.loads(subprocess.check_output([
    "node", "--input-type=module", "-e",
    "import {JLPT_QUESTIONS} from './src/data/jlptData.ts';"
    "import {examLessons} from './src/grove/examLessons.ts';"
    "import {studyLinks} from './src/grove/studyLinks.ts';"
    "console.log(JSON.stringify([JLPT_QUESTIONS,examLessons,studyLinks]))"
]))
data = Path("src/data")
voice = {}
for path in [data/"speech.json", *(data/"extraSpeech").glob("*.json"),
             data/"primerSpeech.json", data/"briefingSpeech.json", data/"examSpeech.json"]:
    voice.update(json.loads(path.read_bytes()))


def button(name):
    return page.get_by_role("button", name=name, exact=True)


def fits():
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), page.url


def hear(label, line, rate=1):
    expected = voice[re.sub(r"\[[^]]+]", "", line)]
    button(label).click()
    page.wait_for_function("sounds.length > 0")
    src, actual = page.evaluate("sounds.shift()")
    assert expected in src and abs(rate-actual)<.01, (label, line, src, expected, actual)


def submit(q, wrong=False):
    if "starBefore" in q:
        pieces = page.locator(".piece-text")
        expect(pieces).to_have_count(4)
        target = {row["id"]:row["text"] for row in q["starFragments"]}
        for i, part in enumerate(q["starCorrectOrder"]):
            j = pieces.all_inner_texts().index(target[part])
            if j != i:
                pieces.nth(i).click()
                pieces.nth(j).click()
        button("回看例句和词语").click()
        button("继续作答").click()
        button("核对语序").click()
    else:
        options = page.locator(".exam-options button")
        expect(options).to_have_count(len(q["options"]))
        index = (q["correctIndex"]+int(wrong)) % len(q["options"])
        options.nth(index).click()
    expect(page.locator(".exam-result h3")).to_contain_text("答案是" if wrong else "答对了")
    page.wait_for_function("([id,v])=>"+profile+".traces['exam-'+id]?.answer===v",
                           arg=[q["id"], -1 if wrong else 1])
    fits()


def study(q, i):
    key = q["id"]
    lesson = lessons[key]
    page.goto(base+"#jlpt/"+key, wait_until="domcontentloaded")
    expect(page.locator(".exam-lesson h2")).to_have_text(lesson["title"])
    expect(page.locator(".exam-prompt")).to_have_count(0)
    expect(page.locator(".exam-companion")).to_have_attribute("href", "#"+links[key][0])
    terms = page.locator(".prep-terms button")
    expect(terms).to_have_count(len(lesson["words"]))
    hear("听例句", lesson["sample"])
    if not i:
        hear("慢听例句", lesson["sample"], .75)
    for head, reading, _ in lesson["words"] if complete else lesson["words"][:1]:
        hear("听读 "+head, reading)
    fits()
    button("合上例句，开始作答").click()
    expect(page.locator(".exam-lesson")).to_have_count(0)
    if q.get("passage"):
        button("注音与查词").click()
        hear("读短文", "".join(t["surface"] for t in q["passage"]))
        button("收起注音").click()
    fits()
    submit(q, not i)
    if "solution" in lesson:
        hear("听完整句", lesson["solution"])
        if not i:
            hear("慢听完整句", lesson["solution"], .75)
    if not i:
        button("回看例句和词语").click()
        button("回到解析").first.click()
        expect(page.locator(".exam-result h3")).to_contain_text("答案是")
        button("下一题").click()
        expect(page).to_have_url(base+"#jlpt/practice-cold")
        page.reload(wait_until="domcontentloaded")
        expect(page.locator(".exam-lesson h2")).to_have_text(lessons["practice-cold"]["title"])


with sync_playwright() as pw:
    engine = getattr(pw, os.getenv("KOTO_ENGINE", "chromium"))
    browser = engine.launch(executable_path=os.getenv("KOTO_BINARY", engine.executable_path))
    page = browser.new_page(viewport={"width":360,"height":780}, reduced_motion="reduce", locale="zh-CN")
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("response", lambda r: errors.append((r.status,r.url)) if r.status >= 400 else None)
    page.set_default_timeout(20000)
    page.add_init_script("""
      window.sounds=[];
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){
        this.addEventListener('playing',()=>sounds.push([this.src,this.playbackRate]),{once:true});
        return play.call(this);
      };
      addEventListener('speech-unavailable',()=>sounds.push(['missing',0]));
    """)
    chosen = [q for q in questions if complete or q["id"] in (
        "practice-clock","practice-museum","q-n3-star","q-lit-tebukuro","practice-archive")]
    for i, q in enumerate(chosen):
        if i == len(chosen)//2:
            page.set_viewport_size({"width":1250,"height":860})
        study(q,i)
        if (i+1)%10==0:
            print("OK", i+1, "lessons")
    button("查看错题本").click()
    expect(page).to_have_url(base+"#jlpt/mistakes")
    for i in range(2):
        page.locator(".mistake-list button").click()
        submit(chosen[0])
        button("回错题本").click()
    expect(page.locator(".mistake-list button")).to_have_count(0)
    button("已掌握").click()
    expect(page.locator(".mistake-list button")).to_have_count(1)
    button("分级练习").click()
    button("全级别").click()
    page.get_by_label("选择题型").select_option("reading")
    page.locator(".question-map button").nth(1).click()
    route = page.url
    assert route.endswith("/all/reading"), route
    page.reload(wait_until="domcontentloaded")
    expect(page.get_by_label("选择题型")).to_have_value("reading")
    expect(page.locator(".question-map button").nth(1)).to_have_attribute("aria-current", "step")
    assert not errors, errors[:6]
    browser.close()
    print("OK",len(chosen),"previews, spoken terms and solutions, corrections, filters and resume")
