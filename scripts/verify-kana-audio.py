"""Exercise real files, cue changes, interruption and both scripts in a fresh browser."""
import hashlib
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

url = os.getenv('KOTO_URL', 'http://127.0.0.1:4173/')
voices = json.loads(Path('src/data/speech.json').read_bytes())
starts = json.loads(Path('src/data/kanaCues.json').read_bytes())
assert len(starts) == 46 and starts == sorted(set(starts))
song = voices['五十音・清音']
assert len(song) == 14
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=p.chromium.executable_path)
    for width in [1300, 390, 320]:
        page = browser.new_page(viewport={'width':width, 'height':850})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.add_init_script("""
          const Play = HTMLMediaElement.prototype.play;
          window.heard = [];
          HTMLMediaElement.prototype.play = function(...args) {
            window.lastSound = this;
            this.addEventListener('playing',()=>heard.push(this.src), {once:true});
            return Play.apply(this,args);
          };
          window.addEventListener('speech-unavailable',()=>heard.push('error'));
        """)
        page.set_default_timeout(30000)
        page.goto(url + '#kana', wait_until='domcontentloaded')
        keys = page.locator('.kana-grid button')
        expect(keys).to_have_count(46)
        play = page.locator('.kana-listen button')
        if url.startswith('http://127.0.0.1'):
            page.locator('.kana-table-wrap').screenshot(path=f'.work/qa/seion-{width}.png')
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        with page.expect_response(lambda r: r.url.endswith('/'+song+'.wav')) as response:
            play.last.click()
        page.wait_for_function("heard.length === 1")
        assert page.evaluate('heard[0]').endswith('/'+song+'.wav')
        expect(page.locator('.kana-listen [lang]')).to_have_text('い')
        play.last.click()
        assert page.evaluate('lastSound.paused')
        body = response.value.body()
        assert hashlib.sha256(body).hexdigest()[:14] == song
        keys.nth(6).click()
        page.wait_for_function("heard.length === 2")
        assert page.evaluate("heard[1]").endswith('/'+voices['き']+'.wav')
        page.locator('.kana-table-wrap').get_by_text('片假名',exact=True).click()
        play.first.click()
        expect(page.locator('.kana-listen [lang]')).to_have_text('キ')
        page.wait_for_function("lastSound.paused")
        assert abs(page.evaluate('lastSound.currentTime')*1000-starts[10]) < 220
        expect(play.first).to_have_text('听か行')
        assert not errors, errors
        print(width, '清音 / 连读 / 截止 / 片假名', song)
        page.get_by_text('浊音与拗音',exact=True).click()
        for tab, title, cells, second, last, script in [
            ('浊音和半浊音','濁音',25,'ギ','ぽ','ポ'),
            ('拗音','拗音',33,'キュ','ぴょ','ピョ'),
        ]:
            page.get_by_role('button',name=tab,exact=True).click()
            keys = page.locator('.variant-grid button')
            expect(keys).to_have_count(cells)
            expect(keys.last.locator('b')).to_have_text(script)
            track = voices['五十音・'+title]
            with page.expect_response(lambda r: r.url.endswith('/'+track+'.wav')) as response:
                play.last.click()
            expect(page.locator('.kana-listen [lang]')).to_have_text(second)
            assert hashlib.sha256(response.value.body()).hexdigest()[:14] == track
            keys.last.click()
            page.wait_for_function("id=>heard.at(-1).endsWith('/'+id+'.wav')",arg=voices[last])
            expect(play.last).to_have_text('连读 '+str(cells)+' 音')
            assert voices[script]==voices[last]
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            if url.startswith('http://127.0.0.1'):
                page.locator('.workbench').screenshot(path=f'.work/qa/variant-{cells}-{width}.png')
            play.first.click()
            expect(page.locator('.kana-listen [lang]')).to_have_text(script)
            if width==1300:
                page.wait_for_function("lastSound.paused")
            else:
                play.first.click()
            expect(page.locator('.kana-listen [lang]')).to_have_text('')
            assert not errors, errors
            print(width, tab, track)
        page.close()
    browser.close()
