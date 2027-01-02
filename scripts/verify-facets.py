"""Follow the idiom links, listen before picking a meaning, then retry and write."""
import json
import os
import re
import subprocess
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base = os.getenv("KOTO_URL", "http://127.0.0.1:4173/")
complete = os.getenv("KOTO_COMPLETE") == "1"
facets = json.loads(subprocess.check_output([
    "node", "--input-type=module", "-e",
    "import {facets} from './src/grove/idioms.ts';console.log(JSON.stringify(facets))"
]))
voice = json.loads(Path("src/data/idiomSpeech.json").read_bytes())


def button(name):
    return page.get_by_role("button", name=name, exact=True)


def fits():
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), page.url


def hear(label,line,rate=1):
    expected = voice[re.sub(r"\[[^]]+]", "", line)]
    button(label).click()
    page.wait_for_function("sounds.length > 0")
    src, actual = page.evaluate("sounds.shift()")
    assert expected in src and abs(rate-actual)<.01, (line, src, expected, actual)


def trace(f,i):
    return page.evaluate("key=>JSON.parse(localStorage.kotonoha_atelier_profile_v1).traces[key]?.answer",
                         f"read-facet-{f['id']}-{i}")


def choose(f,i,correct=True):
    buttons = page.locator(".facet-choices button")
    expect(buttons).to_have_count(3)
    answer = f["clues"][i]
    expect(button(answer)).to_be_visible()
    if correct:
        button(answer).click()
    else:
        buttons.filter(has_not_text=answer).first.click()
    expect(page.locator(".facet-review")).to_contain_text(f["lines"][i][3])
    expect(page.locator(".facet-line")).to_contain_text(f["lines"][i][5])
    expect(page.locator(".facet-choices button.right")).to_contain_text(answer)
    assert trace(f,i)==(1 if correct else -1)
    fits()


def study(f,index):
    target = "#scene/facets/"+f["id"]
    page.locator('.facet-index a[href="'+target+'"]').click()
    terms = page.locator(".facet-definition")
    expect(terms).to_have_count(6)
    expect(page.locator(".facet-quiz")).to_have_count(0)
    for i,(word,kana,gloss,note,line,zh) in enumerate(f["lines"]):
        expect(terms.nth(i)).to_contain_text(gloss)
        hear("听读音 · "+word,word)
        terms.nth(i).click()
        expect(page.locator(".facet-term section")).to_contain_text(note)
        fits()
    hear("慢放",line,.75)
    button("开始听辨").click()
    for i,row in enumerate(f["lines"]):
        expect(page.locator(".facet-choices")).to_have_count(0)
        expect(page.locator(".facet-line")).to_have_count(0)
        hear("听这一句",row[4])
        if i:
            button("显示日语").click()
        else:
            page.locator(".facet-choices").wait_for()
        choose(f,i,i!=0)
        if i==1 and index==0:
            page.reload(wait_until="domcontentloaded")
            button("接着听辨").click()
        else:
            button("下一句" if i<5 else "回看这组").click()
    button("再辨一次 · 1 句").click()
    button("显示日语").click()
    choose(f,0)
    button("回看这组").click()
    expect(page.locator(".facet-retry")).to_have_count(0)
    button("看一种写法").click()
    expect(page.locator(".facet-model")).to_contain_text(f["turn"][3])
    hear("听示例",f["turn"][1])
    if index==0:
        text = "今日はここまで。"
        page.locator("#facet-draft").fill(text)
        page.locator(".facet-pen a").click()
        page.locator('.playbook-note[href="'+target+'/write"]').click()
        expect(page.locator("#facet-draft")).to_have_value(text)
        page.reload(wait_until="domcontentloaded")
        expect(page.locator("#facet-draft")).to_have_value(text)
    page.locator(".facet-study header a").first.click()
    expect(page.locator(".facet-index")).to_be_visible()
    fits()
    print("OK", f["root"], "heard 6 terms, situations and reply; retried 1")


with sync_playwright() as pw:
    engine = getattr(pw, os.getenv("KOTO_ENGINE", "chromium"))
    browser = engine.launch(executable_path=os.getenv("KOTO_BINARY", engine.executable_path))
    page = browser.new_page(viewport={"width":345,"height":770}, reduced_motion="reduce", locale="zh-CN")
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("response", lambda r: errors.append((r.status,r.url)) if r.status >= 400 else None)
    page.set_default_timeout(26000)
    page.add_init_script("""
      window.sounds=[];
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){
        this.addEventListener('playing',()=>sounds.push([this.src,this.playbackRate]),{once:true});
        return play.call(this);
      };
      addEventListener('speech-unavailable',()=>sounds.push(['missing',0]));
    """)
    page.goto(base+"#tree", wait_until="domcontentloaded")
    page.locator('.tree-index a[href="#scene/facets"]').click()
    expect(page.locator(".facet-index a")).to_have_count(len(facets))
    for i,f in enumerate(facets if complete else [facets[16],facets[-1]]):
        page.set_viewport_size({"width":(345,1250,740,398)[i%4],"height":790})
        study(f,i)
    cases = [f["root"] for f in facets] if complete else ["水","手","間"]
    for root in cases:
        page.goto(base+"#tree/"+root,wait_until="domcontentloaded")
        page.locator(".seed-orb").click()
        expect(page.locator(".twig-title h2")).to_have_text(root)
        if root in voice:
            hear("听读音",root)
        if button("例句与释义").is_visible():
            button("例句与释义").click()
        link = page.locator('.tree-detail a[href^="#scene/facets/"]')
        expect(link).to_have_count(1)
        fits()
        link.click()
        expect(page.locator(".facet-print")).to_have_text(root)
    assert not errors, errors[:5]
    print("OK", len(cases), "tree branches back to their study page")
    browser.close()
