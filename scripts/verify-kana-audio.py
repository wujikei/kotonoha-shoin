"""Exercise real files, cue changes, interruption and both scripts in a fresh browser."""
import hashlib
import json
import os
import subprocess
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

url = os.getenv('KOTO_URL', 'http://127.0.0.1:4173/')
voices = json.loads(Path('src/data/speech.json').read_bytes())
starts = json.loads(Path('src/data/kanaCues.json').read_bytes())
assert len(starts) == 46 and starts == sorted(set(starts))
song = voices['五十音・清音']
assert len(song) == 14
ext = '.flac' if url.startswith('https://wujikei.github.io/') else '.wav'


def check_track(raw, stem):
    if ext == '.flac':
        pcm = subprocess.check_output(['ffmpeg','-loglevel','error','-i','pipe:0','-f','s16le','pipe:1'],input=raw)
        original = Path('public/voices', stem+'.wav').read_bytes()
        assert original[44:] == pcm, stem
    else:
        assert hashlib.sha256(raw).hexdigest()[:14] == stem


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
        # Keep exercising the individual files when the optional web booklet is unavailable.
        page.route("**/voices/*.zip", lambda route: route.abort())
        page.set_default_timeout(30000)
        page.goto(url + '#kana', wait_until='domcontentloaded')
        keys = page.locator('.kana-grid button')
        expect(keys).to_have_count(46)
        play = page.locator('.kana-listen button')
        if url.startswith('http://127.0.0.1'):
            page.locator('.kana-table-wrap').screenshot(path=f'.work/qa/seion-{width}.png')
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        with page.expect_response(lambda r: r.url.endswith('/'+song+ext)) as response:
            play.last.click()
        page.wait_for_function("heard.length === 1")
        assert page.evaluate('heard[0]').endswith('/'+song+ext)
        expect(page.locator('.kana-listen [lang]')).to_have_text('い')
        play.last.click()
        assert page.evaluate('lastSound.paused')
        check_track(response.value.body(),song)
        keys.nth(6).click()
        page.wait_for_function("heard.length === 2")
        assert page.evaluate("heard[1]").endswith('/'+voices['き']+ext)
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
            with page.expect_response(lambda r: r.url.endswith('/'+track+ext)) as response:
                play.last.click()
            expect(page.locator('.kana-listen [lang]')).to_have_text(second)
            check_track(response.value.body(),track)
            keys.last.click()
            page.wait_for_function("id=>heard.at(-1).endsWith('/'+id)",arg=voices[last]+ext)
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
        page.get_by_role('button',name='听音选字',exact=True).click()
        quiz = page.locator('.sound-quiz')
        choices = quiz.locator('.quiz-grid button')
        def action(name):
            quiz.get_by_role('button', name=name, exact=True).click()
        page.evaluate("""() => {
          const play = HTMLMediaElement.prototype.play;
          HTMLMediaElement.prototype.play = function() {
            HTMLMediaElement.prototype.play=play;
            return Promise.reject(new Error('first playback blocked'));
          };
        }""")
        action('开始听音')
        expect(choices.first).to_be_disabled()
        action('再听一次')
        expect(choices.first).to_be_enabled()
        expect(page.locator('.audio-alert')).to_have_count(0)
        for label in ['浊音和半浊音','拗音','全表混合']:
            action(label)
            previous = None
            for turn in range(4):
                action('下一题' if turn else '开始听音')
                expect(choices.first).to_be_enabled()
                symbols = choices.all_text_contents()
                sounds = [voices[x] for x in symbols]
                assert len(set(sounds)) == 4, symbols
                if label=='拗音':
                    assert all(len(x)==2 for x in symbols)
                heard = page.evaluate("heard.at(-1)").split('/')[-1].split('.')[0]
                assert heard in sounds and heard != previous, (symbols, heard)
                previous = heard
                if turn==0:
                    action('平假名')
                    assert [voices[x] for x in choices.all_text_contents()] == sounds
                    action('片假名')
                choices.nth(sounds.index(heard)).click()
                expect(quiz.get_by_role('status')).to_contain_text('听对了')
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            if label=='拗音' and url.startswith('http://127.0.0.1'):
                quiz.screenshot(path=f'.work/qa/kana-quiz-{width}.png')
        assert not errors,errors
        print(width,'听音选字：拗音、浊音、混合、播放失败重试')
        page.close()
    browser.close()
