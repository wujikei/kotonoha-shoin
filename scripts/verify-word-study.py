import json
import os
from playwright.sync_api import sync_playwright, expect

base = os.getenv('KOTO_URL','http://127.0.0.1:4173/')
key = 'kotonoha_atelier_profile_v1'
with sync_playwright() as pw:
    engine = getattr(pw,os.getenv('KOTO_ENGINE','chromium'))
    browser = engine.launch(executable_path=os.getenv('KOTO_BINARY',engine.executable_path))
    page = browser.new_page(viewport={'width':1280,'height':800},reduced_motion='reduce')
    page.set_default_timeout(18000)
    page.set_default_navigation_timeout(60000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base+'#kana/ku')
    table = page.locator('.kana-grid button')
    expect(table).to_have_count(46)
    for i in range(46):
        table.nth(i).click()
        kana = table.nth(i).locator('b').inner_text()
        page.get_by_text('用这行读词',exact=True).click()
        card = page.locator('dialog .word-sound').first
        expect(card).to_be_visible()
        assert kana in card.inner_text(),(kana,card.inner_text())
        page.keyboard.press('Escape')
    page.set_viewport_size({'width':320,'height':670})
    page.goto(base+'#learn/1')
    advance = page.locator('.lesson-actions .primary-action')
    advance.click()
    page.get_by_text('遮住词义',exact=True).click()
    page.locator('.show-gloss').first.click()
    expect(page.locator('.word-note')).to_have_count(1)
    page.locator('.word-save').first.click()
    advance.click()
    advance.click()
    expect(page.locator('.check-options')).to_be_visible()
    page.get_by_text('翻看本课词语',exact=True).click()
    expect(page.locator('dialog .word-save').first).to_be_disabled()
    page.keyboard.press('Escape')
    page.goto(base+'#learn/listen/1')
    expect(page.locator('.ear-line')).to_have_count(5)
    page.get_by_text('第 2 课词语').click()
    expect(page.locator('dialog .word-list')).to_contain_text('駅')
    page.keyboard.press('Escape')
    page.get_by_text('开始听辨').click()
    expect(page.locator('.check-options button:disabled')).to_have_count(3)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    current = json.loads(page.evaluate('localStorage.getItem("'+key+'")'))
    assert current.pop('wordLessons')==[1]
    current['lessonSteps']['2']=3
    # Import the old profile before React starts. The outgoing page saves study time on hide.
    page.evaluate("v=>sessionStorage.setItem('legacy',JSON.stringify(v))",current)
    page.add_init_script("""
        if (sessionStorage.legacy) {
            localStorage.setItem('%s',sessionStorage.legacy);
            sessionStorage.removeItem('legacy');
        }
    """ % key)
    page.reload()
    expect(page.locator('.ear-preview')).to_be_visible()
    page.goto(base+'#learn/2')
    expect(page.locator('.word-list')).to_be_visible()
    expect(advance).to_contain_text('回到选一选')
    advance.click()
    expect(page.locator('.mini-check h2')).to_contain_text('脸')
    page.reload()
    expect(page.locator('.mini-check h2')).to_contain_text('脸')
    page.goto(base+'#learn/26')
    advance.click()
    compare = page.locator('.word-contrast')
    expect(compare.locator('b')).to_have_text(['行きません','行きました'])
    page.get_by_text('遮住词义',exact=True).click()
    expect(compare.locator('button span')).to_have_count(0)
    page.get_by_text('显示词义',exact=True).click()
    expect(compare).to_contain_text('句尾')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    browser.close()
    print(engine.name,'OK: 46 row anchors, reveal/save, chapter preview, legacy question resume')
