"""Read two versions of an event, cite each, compare, and keep a personal response."""
import json
import os
import re
import subprocess
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base = os.getenv("KOTO_URL", "http://127.0.0.1:4173/")
complete = os.getenv("KOTO_COMPLETE") == "1"
profile = "JSON.parse(localStorage.kotonoha_atelier_profile_v1)"
duets = json.loads(subprocess.check_output([
    "node", "--input-type=module", "-e",
    "import {duets} from './src/grove/duets.ts';console.log(JSON.stringify(duets))"
]))
data = Path("src/data")
voice = {}
for path in [data/"speech.json", *(data/"extraSpeech").glob("*.json"),
             data/"primerSpeech.json", data/"briefingSpeech.json", data/"preludeSpeech.json", data/"duetSpeech.json",
             data/"advanceSpeech.json", data/"counterpointSpeech.json"]:
    voice.update(json.loads(path.read_bytes()))


def button(name):
    return page.get_by_role("button", name=name, exact=True)


def fits():
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), page.url


def check(line, rate=1):
    expected = voice[re.sub(r"\[[^]]+]", "", line)]
    page.wait_for_function("sounds.length > 0")
    src, actual = page.evaluate("sounds.shift()")
    assert expected in src and abs(rate-actual)<.01, (line, src, expected, actual)


def hear(label,line,rate=1):
    button(label).click()
    check(line,rate)


def study(d,index):
    route = "#path/"+d["level"]
    page.goto(base+route, wait_until="domcontentloaded")
    button('双文对读').click()
    target = route+"/"+d["id"]
    page.locator('.trail-step[href="'+target+'"]').click()
    expect(page.locator(".duet h1")).to_have_text(d["title"])
    expect(page.locator(".duet-join")).to_have_count(0)
    expect(page.locator(".duet-pen")).to_have_count(0)
    for head, reading, _ in d["words"] if complete else d["words"][:2]:
        hear("听读 "+head,reading)
    fits()
    button("读两篇原文").click()
    for k,s in enumerate(d["sides"]):
        part = page.locator(".leaf-"+str(k))
        mark = part.locator(".duet-pin")
        name = "甲乙"[k]
        right = s["right"]
        if not k:
            button("只听").click()
            expect(part.locator(".grove-line")).to_have_count(0)
            button("切换连听语速").click()
            hear("听"+name+"篇第1句",s["lines"][0][0],.75)
            button("切换连听语速").click()
            button("日文").click()
        if not index:
            button("连听"+name+"篇").click()
            for ja,*_ in s["lines"]:
                check(ja)
        button("对译").click()
        expect(part.locator(".duet-zh")).to_have_count(len(s["lines"]))
        fits()
        if complete:
            for j,(ja,zh,why) in enumerate(s["lines"]):
                if index:
                    hear("听"+name+"篇第"+str(j+1)+"句",ja)
                if j!=right:
                    mark.nth(j).click()
                    expect(part.locator(".duet-feedback")).to_contain_text(why)
        mark.nth(right).click()
        expect(part.locator(".duet-feedback")).to_contain_text(s["lines"][right][2])
        if not k:
            expect(page.locator(".duet-join")).to_have_count(0)
            button("接着读乙篇").click()
    fits()
    votes = page.locator(".duet-vote .duet-pin")
    options = votes.locator(".duet-zh").all_inner_texts()
    for j,(ja,zh,_) in enumerate(d["options"]):
        hear("听判断"+str(options.index(zh)+1),ja)
    pick = 1 if not index else 0
    votes.nth(options.index(d["options"][pick][1])).click()
    expect(page.locator(".duet-result")).to_contain_text(d["options"][pick][2])
    page.wait_for_function("([id,v])=>"+profile+".traces['read-'+id]?.answer===v",arg=[d["id"],-1 if pick else 1])
    text = "窓を開けた。"+d["title"]
    page.locator("#duet-draft").fill(text)
    button("看一种写法").click()
    hear("听参考写法",d["model"][0])
    hear("慢听参考写法",d["model"][0],.75)
    fits()
    if not index:
        button("再试一次").click()
        expect(page.locator(".duet-join")).to_have_count(0)
        expect(page.locator("#duet-draft")).to_have_value(text)
        page.locator(".duet-pen a").click()
        page.locator('.playbook-note[href="'+target+'"]').click()
        expect(page.locator("#duet-draft")).to_have_value(text)
        page.reload(wait_until="domcontentloaded")
        expect(page.locator("#duet-draft")).to_have_value(text)
    print("OK", d["id"], "evidence, dialogue and journal")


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
    for i,d in enumerate(duets if complete else [duets[0],duets[-1]]):
        page.set_viewport_size({"width":345 if not i%2 else 1260,"height":790})
        study(d,i)
    assert not errors, errors[:6]
    browser.close()
