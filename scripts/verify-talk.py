import os
from playwright.sync_api import sync_playwright, expect

base = os.getenv('KOTO_URL', 'http://127.0.0.1:4173/')
name = os.getenv('KOTO_ENGINE', 'chromium')
with sync_playwright() as p:
    engine = getattr(p, name)
    opts = {'args': ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']} if name == 'chromium' else {}
    browser = engine.launch(executable_path=os.getenv('KOTO_BINARY', engine.executable_path), **opts)
    page = browser.new_page(viewport={'width': 320, 'height': 740}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('response', lambda r: errors.append((r.url, r.status)) if r.status >= 400 else None)
    page.set_default_timeout(30000)
    expect.set_options(timeout=18000)
    page.add_init_script("""
      const key = 'kotonoha_atelier_profile_v1';
      if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({
        theme:'yozakura',kanaMastered:['あ'],fsrsCards:{},stampedDates:[],atlasLines:['19430']
      }));
      window.historyAudio = [];
      const start = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function() {
        this.addEventListener('playing',()=>window.historyAudio.push(this.src.startsWith('blob:') ? 'recording' : this.src.split('/').pop()),{once:true});
        return start.call(this);
      };
    """)
    def click(text):
        page.get_by_text(text, exact=True).first.click()
    def heard(n):
        page.wait_for_function('n => window.historyAudio.length >= n', arg=n)
        return page.evaluate('window.historyAudio')
    page.goto(base + '#atlas', wait_until='domcontentloaded')
    page.locator('a[href="#atlas/talk"]').first.click()
    expect(page.locator('.talk-list li')).to_have_count(47)
    click('点单')
    expect(page.locator('.talk-head nav [aria-current]')).to_have_text('点单')
    assert 3 < page.locator('.talk-list li').count() < 15
    page.locator('.talk-list li a[href$="/03201"]').click()
    expect(page.locator('.talk h1')).to_have_text('一口荞麦面')
    click('慢速')
    page.get_by_label('听对方的第一句').click()
    opening = heard(1)[0]
    assert opening.endswith('.wav')
    assert page.locator('.talk-choices').evaluate("""el => {
      const pane=el.closest('.atlas-journal');
      const end=el.getBoundingClientRect().bottom;
      const top=document.querySelector('.talk-controls').getBoundingClientRect().top;
      return end<=pane.getBoundingClientRect().bottom+2 || top<=pane.getBoundingClientRect().top+2;
    }""")
    click('读音')
    click('译文')
    expect(page.locator('.talk-turn').first).to_contain_text('もういっぱい')
    click('もう一杯お願いします。')
    expect(page.locator('.talk-result')).to_contain_text('再试一次')
    expect(page.locator('.talk-head')).to_contain_text('0 /')
    click('ごちそうさまでした。')
    expect(page.locator('.talk-result')).to_be_focused()
    expect(page.locator('.talk-result')).to_contain_text('ありがとうございました。')
    expect(page.locator('.talk-head')).to_contain_text('1 /')
    page.wait_for_function("() => !document.querySelector('.talk-hear[data-active=true]')")
    click('慢速')
    page.evaluate('window.historyAudio.length = 0')
    click('连听三句')
    demo = heard(3)
    assert demo[0] == opening and len(set(demo)) == 3, demo
    click('录下回答')
    dialog = page.locator('.talk-recorder')
    expect(dialog).to_be_visible()
    wave = dialog.locator('.sound-measure svg').first
    expect(wave).to_be_visible()
    assert wave.bounding_box()['width'] > 180
    if name == 'chromium':
        click('开始录音')
        expect(dialog.locator('.record-light')).to_contain_text('正在录音')
        page.wait_for_timeout(1050)
        click('停止录音')
        expect(dialog.locator('.sound-measure')).to_have_count(2)
        page.evaluate('window.historyAudio.length = 0')
        click('把我放进对话')
        splice = heard(3)
        assert splice == [demo[0], 'recording', demo[-1]], splice
        click('停止合听')
        expect(dialog.locator('.voice-splice [aria-current]')).to_have_count(0)
        page.get_by_label('删除本句录音').click()
        expect(dialog.locator('audio')).to_have_count(0)
    dialog.get_by_label('关闭', exact=True).click()
    assert page.evaluate("document.querySelector('.atlas-journal').scrollWidth <= document.querySelector('.atlas-journal').clientWidth")
    page.locator('.talk-lesson .walk-entrances a').first.click()
    expect(page.locator('.talk h1')).not_to_have_text('一口荞麦面')
    page.locator('.talk-head a').click()
    expect(page.locator('.talk-list li a[href$="/03201"] [aria-label="已练习"]')).to_have_count(1)
    click('全部')
    expect(page.locator('.talk-list li')).to_have_count(47)
    page.reload()
    expect(page.locator('.talk-list li')).to_have_count(47)
    expect(page.locator('.talk-head')).to_contain_text('1 / 47')
    page.set_viewport_size({'width': 1366, 'height': 810})
    page.goto(base+'#atlas/09201/learn')
    click('听完这句，试着接话')
    expect(page.locator('.talk img')).to_have_attribute('src', '/atlas/fronts/136462154.jpg')
    page.locator('.photo-mount').click()
    expect(page.locator('.fudoki-lightbox')).to_be_visible()
    page.keyboard.press('Escape')
    page.goto(base + '#vault')
    expect(page.locator('a[href="#atlas/talk"]')).to_contain_text('1 / 47')
    expect(page.locator('a[href="#atlas/trail"]')).to_contain_text('1 句读懂')
    page.goto(base + '#home')
    page.locator('.late-shelf').scroll_into_view_if_needed()
    line = page.locator('.seasonal-talk button').inner_text()
    page.locator('.seasonal-talk .text-link').click()
    expect(page.locator('.talk-turn').first).to_contain_text(line)
    assert not errors, errors
    browser.close()
    print(name, 'city audio, alternate replies, progress migration, local photos, season', '+ live recording splice' if name == 'chromium' else '')
