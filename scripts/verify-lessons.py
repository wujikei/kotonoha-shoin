import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.getenv('KOTO_URL', 'http://127.0.0.1:4173/')
plates = json.loads(Path('src/data/lessonPlates.json').read_bytes())
cuts = json.loads(Path('src/data/lessonClips.json').read_bytes())
timing = json.loads(Path('src/data/lessonsCues.json').read_bytes())
labels = list(timing)
cues = list(timing.values())

with sync_playwright() as pw:
    engine = getattr(pw, os.getenv('KOTO_ENGINE', 'chromium'))
    browser = engine.launch(executable_path=os.getenv('KOTO_BINARY', engine.executable_path))
    page = browser.new_page(viewport={'width': 360, 'height': 740}, reduced_motion='reduce')
    page.set_default_timeout(14000)
    expect.set_options(timeout=12000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append((r.url, r.status)) if r.status >= 400 else None)
    page.add_init_script("""
        window.models=[];
        const play=HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play=function(...args) {
          models.push(this);
          return play.apply(this,args);
        };
    """)

    def click(s):
        page.get_by_text(s, exact=True).first.click()

    def begin(n):
        page.goto(base + '#learn/' + str(n))
        expect(page.locator('.lesson-kicker')).to_contain_text('第 '+str(n)+' 课')
        expect(page.locator('.mobile-nav')).not_to_be_visible()
        expect(page.get_by_text('下一步', exact=True)).to_be_in_viewport(ratio=0.98)
        click('下一步')
        expect(page.locator('.word-list')).to_be_visible()
        if n == 1:
            expect(page.locator('.word-sound')).to_have_count(4)
            click('遮住词义')
            page.locator('.show-gloss').first.click()
            expect(page.locator('.word-note strong')).to_have_text('蓝色')
        click('下一步')
        expect(page.locator('.hear-parts button')).to_have_count(len(cues[n-1]))
        page.locator('.model-sheet img').evaluate('img=>img.decode()')
        assert page.locator('.model-sheet img').get_attribute('src') == plates[n-1]['picture']
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), n
        click('录下自己的读法')
        expect(page.get_by_role('img', name='示范音量起伏')).to_be_visible()
        expect(page.get_by_role('button', name='开始录音')).to_be_enabled()
        page.keyboard.press('Escape')
        expect(page.locator('dialog')).to_have_count(0)

    begin(1)
    page.locator('.lesson-picture').click()
    expect(page.locator('.zoom-window')).to_have_attribute('data-ready', 'true')
    page.get_by_label('查看原始尺寸').click()
    expect(page.locator('.lens-tools output')).to_have_text('100%')
    page.get_by_label('适合窗口').click()
    expect(page.locator('.zoom-window')).to_have_attribute('data-fit','true')
    page.keyboard.press('Escape')
    expect(page.locator('dialog')).to_have_count(0)
    page.locator('.hear-parts button').first.click()
    page.wait_for_function('models.length&&models.at(-1).ended')
    expect(page.locator('.hear-parts [data-now=true]')).to_have_count(0)
    click('想一想，再点开中文意思')
    expect(page.locator('.model-gloss')).to_have_text('蓝色')
    click('下一步')
    click('翻看本课词语')
    expect(page.locator('dialog .word-list')).to_contain_text('い・え')
    page.keyboard.press('Escape')
    page.locator('.check-options button').filter(has_text='え').click()
    expect(page.get_by_text('下一步', exact=True)).to_be_disabled()
    for answer in ('い','いえ'):
        page.locator('.check-options button').filter(has_text=answer).first.click()
        click('下一步')
    for sound in ('あ','お'):
        page.locator('.puzzle-pieces').get_by_text(sound, exact=True).click()
    click('完成本课')
    expect(page.locator('.course-done')).to_be_visible()
    expect(page.locator('.mobile-nav')).to_be_visible()
    page.locator('.course-done .primary-action').click()
    expect(page.locator('.lesson-kicker')).to_contain_text('第 2 课')
    for n,i in [(13,1),(14,2),(15,1)]:
        begin(n)
        page.locator('.hear-parts button').nth(i).click()
        expect(page.locator('.hear-parts button[data-now=true]')).to_have_count(1)
        assert page.evaluate('models.at(-1).playbackRate<0.8')
        click('停止')
        expect(page.locator('.hear-parts [data-now=true]')).to_have_count(0)
    for n in (16,19,27,31,40):
        begin(n)
        tokens=page.locator('.hear-parts button')
        index=len(cues[n-1])-2
        tokens.nth(index).click()
        page.wait_for_function('models.at(-1).ended')
        file,duration=page.evaluate('[models.at(-1).src,models.at(-1).duration]')
        marks=cues[n-1]
        assert file.endswith('/'+cuts[labels[n-1]][index]+'.wav')
        assert abs(duration*1000-(marks[index+1]-marks[index]))<2
        expect(page.locator('.hear-parts [data-now=true]')).to_have_count(0)
        tokens.last.click()
        click('下一步')
        assert page.evaluate('models.at(-1).paused')
        click('上一步')
        if n==19:
            page.locator('.lesson-picture').click()
            page.locator('.lesson-case .plate-label>a').click()
            expect(page).to_have_url(base+plates[n-1]['href'])
            expect(page.locator('.atlas-journal')).to_contain_text('貴志')
        if n==40:
            click('慢速')
            expect(page.locator('.model-sheet [data-now=true]')).to_have_count(1)
            click('下一步')
            assert page.evaluate('models.at(-1).paused')
            page.reload()
            expect(page.locator('[aria-current=step]')).to_contain_text('辨一辨')
    assert not errors, errors
    print(engine.name,'OK: step navigation, lens, quiz, special morae, timed segments, interruptions, station and resume')
    browser.close()
