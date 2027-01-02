"""Keep an annotated reading, clip, and study card together across all four lesson routes."""
import json
import os
from pathlib import Path
from urllib.parse import unquote

from playwright.sync_api import expect, sync_playwright

base = os.getenv('KOTO_URL', 'http://127.0.0.1:4173/')
profile = 'JSON.parse(localStorage.kotonoha_atelier_profile_v1)'
latest = 'Object.values('+profile+'.groves).sort((a,b)=>b.at-a.at)[0]'
clips = json.loads(Path("src/data/counterpointSpeech.json").read_bytes())


def button(label):
    return page.get_by_role('button', name=label, exact=True)


def detail(term):
    expect(page.locator(".twig-title h2")).to_have_text(term)
    page.locator('.twig[aria-busy=true]').wait_for(state='detached')
    if button("例句与释义").is_visible():
        button("例句与释义").click()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert page.locator('.twig-scroll').evaluate('e=>e.scrollWidth<=e.clientWidth+1')


def link(route, word, kana):
    page.goto(base+'#'+route, wait_until='domcontentloaded', timeout=60000)
    button('听读 '+word).click()
    tag = page.get_by_role("link", name="在词树里展开"+word, exact=True)
    code = 'u:'+route.rsplit('/',1)[-1]+':'+kana
    assert unquote(tag.get_attribute('href')) == '#tree/'+word+'/'+code
    tag.click()
    page.locator('.seed-orb[aria-busy=false]').click()
    detail(word)
    assert page.evaluate(latest+'.nodes[0].key') == code+':'+word
    expect(source).to_have_attribute("href","#"+route)


with sync_playwright() as pw:
    engine = getattr(pw, os.getenv('KOTO_ENGINE','chromium'))
    browser = engine.launch(executable_path=os.getenv('KOTO_BINARY',engine.executable_path))
    page = browser.new_page(viewport=dict(width=1380,height=905), locale='zh-CN', reduced_motion='reduce')
    page.set_default_timeout(25000)
    expect.set_options(timeout=20000)
    errors = []
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("response",lambda r:errors.append(r.url) if r.status>=400 else None)
    page.add_init_script("""
        window.sounds=[];
        const play=HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play=function(){
            this.addEventListener('playing',()=>sounds.push([new URL(this.src).pathname,this.playbackRate]),{once:true});
            return play.call(this);
        };
    """)
    slip = page.locator('.study-slip[open]')
    source = slip.locator('a.study-source')
    link("path/N1/doorbell","間","ま")
    assert page.evaluate(latest+".nodes.some(n=>n.via==='同课 · 铃响以后的两秒')")
    line = "私が何度も聞き返したのは、音と音の間にある、あの短い間を聞きたかったからだ。"
    assert slip.locator("ruby:has(mark) rt").all_text_contents()==['みじか','ま']
    assert ''.join(slip.locator('mark').all_text_contents())=='短い間を'
    for title, rate in [('听课中原句',1),('慢听原句',.75)]:
        page.evaluate('sounds.length=0')
        button(title).click()
        page.wait_for_function('sounds.some(([src])=>src==="/oral/'+clips[line]+'.flac")')
        assert page.evaluate("sounds.at(-1)")==['/oral/'+clips[line]+'.flac',rate]
    button("加入复习").click()
    page.wait_for_function(profile+".savedWords['primer-間-ま']?.example")
    assert page.evaluate(profile+".savedWords['primer-間-ま'].example")==line
    for turn in range(2):
        button('连到同课词「呼び鈴」').click()
        detail("呼び鈴")
        expect(source).to_have_attribute("href","#path/N1/doorbell")
        count = page.locator('.twig').count()
        assert 5<=count<=6
        if not turn:
            first = count
        assert first==count
        button("连到同课词「間」").click()
        detail("間")
    source.click()
    button("听读 間").click()
    expect(page.locator('.prep-keep button',has_text="已加入")).to_be_disabled()
    print('OK ambiguous 間, exact quote, original/slow, FSRS, two walks without a cycle')

    page.set_viewport_size(dict(width=360,height=784))
    link("path/N1/soundgap","足音","あしおと")
    slip.locator(".study-topic button").click()
    expect(slip.locator(".study-topic button")).to_contain_text("2/")
    slip.locator(".next-example").click()
    expect(source).not_to_have_attribute("href","#path/N1/soundgap")
    link("path/N1/trace","駅舎","えきしゃ")
    expect(slip.locator(".twig-quote")).to_contain_text("木造")
    button("本课句型").click()
    page.wait_for_function(latest+".nodes.some(n=>n.key.startsWith('p:trace:'))")
    link("jlpt/practice-water","水","みず")
    expect(slip.locator(".twig-quote")).to_have_count(0)
    assert "水をください" not in slip.inner_text()
    assert not errors,errors[:3]
    print('OK mobile related readings, grammar expansion, exam context without giving away the answer')
    browser.close()
