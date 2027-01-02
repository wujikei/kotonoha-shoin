"""Use completed listening to choose both questions and distractors, replay, retry and follow the source."""
import os
from urllib.parse import quote

from playwright.sync_api import expect, sync_playwright

base = os.getenv('KOTO_URL', 'http://127.0.0.1:4173/')


def button(title):
    return page.get_by_role("button", name=title, exact=True)


def plant(seed, width):
    page.set_viewport_size(dict(width=width,height=790))
    page.goto(base+'#tree/'+quote(seed),wait_until='domcontentloaded',timeout=60000)
    page.locator('.seed-orb[aria-busy=false]').click()
    page.wait_for_function("document.querySelectorAll('.twig').length===5 && !document.querySelector('.twig.opening')")
    button('沿枝听辨').click()
    expect(ear).to_be_visible()
    fits()


def fits():
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert ear.evaluate("e=>e.scrollWidth<=e.clientWidth+1")


def wait_track():
    page.wait_for_function("played.length")
    return page.evaluate("played.shift()")


def hear(word):
    label=button('听读「'+word+'」')
    gloss=label.locator(':scope>span>span').first.inner_text()
    label.click()
    src, rate = wait_track()
    assert rate==1 and src.startswith('/oral/'),(word,src,rate)
    expect(label.locator('[aria-label=听过]')).to_be_visible()
    return src,gloss


def answer(wrong=False, slow=False):
    src, rate = wait_track()
    assert rate==1 and src in terms
    expect(options).to_have_count(len(terms))
    assert set(options.all_inner_texts())==set(terms.values())
    if slow:
        button('慢听').click()
        assert wait_track()==[src,.72]
    i=options.all_inner_texts().index(terms[src])
    options.nth(1-i if wrong else i).click()
    expect(ear.locator('button[data-tone=right]')).to_have_text(terms[src])
    expect(ear.locator('.ear-role')).to_have_count(2 if wrong else 1)
    assert ear.locator('.ear-role').first.inner_text()=='原声'
    fits()
    return src


with sync_playwright() as pw:
    engine = getattr(pw,os.getenv("KOTO_ENGINE","chromium"))
    browser = engine.launch(executable_path=os.getenv("KOTO_BINARY",engine.executable_path))
    page = browser.new_page(locale="zh-CN",reduced_motion="reduce")
    page.set_default_timeout(35000)
    expect.set_options(timeout=17000)
    page.add_init_script("""
      window.played=[];
      window.openAudio=new Set();
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(...args){
        this.addEventListener("playing",()=>{
          played.push([new URL(this.currentSrc).pathname,this.playbackRate]);
          openAudio.add(this);
        },{once:true});
        return play.apply(this,args);
      };
    """)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("response",lambda r:errors.append(r.url) if r.status>=400 else None)
    ear = page.locator(".branch-ear")
    options = ear.locator('.ear-options button')
    primary = ear.locator('footer .primary-action')
    plant('わけではない',1280)
    expect(primary).to_be_disabled()
    button('听读「わけではない」').click()
    wait_track()
    ear.locator('li.ear-active button').first.click()
    expect(ear.locator('[aria-label=听过]')).to_have_count(0)
    first=hear('わけではない')
    expect(primary).to_be_disabled()
    terms = dict([first,hear('とは限らない')])
    assert len(terms)==2
    primary.click()
    missed = answer(wrong=True,slow=True)
    primary.click()
    assert answer()!=missed
    primary.click()
    expect(ear.locator('li')).to_have_count(1)
    primary.click()
    assert answer()==missed
    primary.click()
    expect(ear.locator("h3")).to_contain_text("听对了 1 项")
    target=ear.locator('li b').first.inner_text()
    button('回到「'+target+'」').click()
    expect(ear).not_to_be_visible()
    expect(page.locator(".twig-title h2")).to_have_text(target)
    print("OK two grammar cues only after full listens, no unseen choices, slow replay, one mistake retried and linked")

    for seed in ('月','き'):
        plant(seed,320)
        button('沿枝连听').click()
        expect(ear.locator('[aria-label=听过]')).to_have_count(ear.locator('li').count(),timeout=40000)
        expect(primary).to_be_enabled()
        primary.click()
        options.first.wait_for()
        fits()
        page.keyboard.press('Escape')
        expect(ear).not_to_be_visible()
        page.wait_for_function("[...openAudio].every(a=>a.ended||a.paused)")
        assert page.locator('.twig').count()==5
        print('OK mobile',seed,'batch, narrow viewport and stop on dismissal')
    assert not errors,errors[:3]
    browser.close()
