"""Move between cover tracks without losing a session or the cover art."""
import json
import os
import subprocess

from playwright.sync_api import expect, sync_playwright

base = os.getenv('KOTO_URL', 'http://127.0.0.1:4173/')
units = json.loads(subprocess.check_output([
    'node', '--input-type=module', '-e',
    "import{units}from'./src/grove/course.ts';console.log(JSON.stringify(units.filter(u=>u.level==='N1')))"
]))


def home():
    page.evaluate("location.hash='home'")
    page.locator('.cover-choices').wait_for()


def choose(name):
    page.get_by_role('button', name=name, exact=True).click()


def profile():
    return page.evaluate("JSON.parse(localStorage.kotonoha_atelier_profile_v1)")


def reload(data):
    page.evaluate("v=>localStorage.kotonoha_atelier_profile_v1=JSON.stringify(v)", data)
    page.reload(wait_until='domcontentloaded')
    page.locator('.cover-choices').wait_for()


def fits():
    assert page.evaluate("""() => {
        const box=s=>document.querySelector(s).getBoundingClientRect();
        const selectors=['.cover-choices','.feature h1','.cover-levels','.feature-buttons'];
        return document.documentElement.scrollWidth<=innerWidth+1 &&
          selectors.every(s=>document.querySelector(s).scrollWidth<=box(s).width+2) &&
          box('.cover-levels').top>=box('.feature h1').bottom-1 &&
          box('.cover-levels').bottom<=box('.feature-copy p').top+1;
    }"""), (profile()['theme'], page.viewport_size)


with sync_playwright() as pw:
    engine = getattr(pw, os.getenv('KOTO_ENGINE', 'chromium'))
    browser = engine.launch(executable_path=os.getenv('KOTO_BINARY', engine.executable_path))
    page = browser.new_page(viewport=dict(width=380,height=806),locale='zh-CN',reduced_motion='reduce')
    page.set_default_timeout(25000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append((r.status,r.url)) if r.status>=400 else None)
    page.goto(base+'#home',wait_until='domcontentloaded',timeout=60000)
    primary = page.locator('.feature-buttons .primary-action')
    expect(primary).to_have_attribute('href','#learn/1')
    old = profile()
    old.pop('homeTrack',None)
    old.pop('homeLevel',None)
    reload(old)
    expect(primary).to_have_text('开始第一课')
    choose('进阶研习')
    for level in ('N5','N4','N3','N2','N1'):
        choose(level)
        expect(page.locator('.feature-buttons .text-link')).to_have_attribute('href','#path/'+level)
    basePath='#path/N1/'
    expect(primary).to_have_attribute('href',basePath+units[0]['points'][0][0])
    page.locator('.feature-buttons .text-link').click()
    part=units[-2]['points']
    page.locator('.syllabus-compact select').select_option(part[0][0])
    page.locator('.trail-step').first.click()
    expect(page.locator('.trail-lesson h1')).to_have_text(part[0][1])
    choose('准备好了，听一句新的')
    page.locator('.trail-choices button').first.wait_for()
    home()
    expect(primary).to_have_attribute('href',basePath+part[0][0])
    primary.click()
    choose('准备好了，听一句新的')
    choose(part[0][4][1])
    page.locator('.trail-choices .good').wait_for()
    home()
    expect(primary).to_have_attribute('href',basePath+part[1][0])
    page.locator('.feature-buttons .text-link').click()
    expect(page.locator('.trail-hero .primary-action')).to_have_attribute('href',basePath+part[1][0])
    home()
    choose('情境听说')
    expect(primary).to_have_attribute('href','#scene/moon')
    page.evaluate("location.hash='scene/letters/maple'")
    page.locator('.post-fold').click()
    page.locator('.post-edit textarea').fill('その窓から、何が見えた？')
    home()
    expect(primary).to_have_attribute('href','#scene/letters/maple')
    primary.click()
    expect(page.locator('.post-edit textarea')).to_have_value('その窓から、何が見えた？')
    home()
    choose('无限词树')
    primary.click()
    page.locator('.seed-orb[aria-busy=false]').click()
    page.locator('.twig-title h2').wait_for()
    home()
    expect(primary).to_have_text('回到词树')
    primary.click()
    expect(page.locator('.twig-title h2')).to_have_text('月')
    home()
    choose('进阶研习')
    expect(primary).to_have_attribute('href',basePath+part[1][0])
    for theme in ('washi','ukiyo','glass','yozakura','anime'):
        reload({**profile(),'theme':theme})
        expect(page.locator('.cover-levels [aria-pressed=true]')).to_have_text('N1')
        for width in (320,390,610,760,768,1024,1365):
            page.set_viewport_size(dict(width=width,height=640 if width<768 else 840))
            page.evaluate('document.fonts.ready')
            fits()
        print('OK',theme,flush=True)
    choose('入门课')
    expect(primary).to_have_attribute('href','#learn/1')
    assert not errors,errors[:5]
    browser.close()
    print('OK',engine.name,'tracks, old profile, re-entry and progress')
