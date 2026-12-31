"""Exercise handwriting and recorded word gaps from the regular kana table."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.getenv('KOTO_URL','http://127.0.0.1:4173/')
name = os.getenv('KOTO_ENGINE','chromium')
voices = json.loads(Path('src/data/speech.json').read_bytes())
for file in Path('src/data/extraSpeech').glob('*.json'):
    voices.update(json.loads(file.read_bytes()))
with sync_playwright() as p:
    engine = getattr(p,name)
    browser = engine.launch(executable_path=os.getenv('KOTO_BINARY',engine.executable_path))
    page = browser.new_page(viewport={'width':390,'height':844},has_touch=True)
    page.set_default_timeout(45000)
    expect.set_options(timeout=30000)
    errors = []
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
    page.add_init_script("""window.played=[];
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){played.push(this.src);return play.call(this)};""")
    sel = page.locator
    btn = lambda label:page.get_by_role('button',name=label,exact=True)
    profile = lambda:page.evaluate("JSON.parse(localStorage.kotonoha_atelier_profile_v1)")
    page.goto(base+'#kana/shi/kata',wait_until='domcontentloaded')
    sel('.pair-neighbors a').first.click()
    expect(sel('.pair-voice b')).to_have_text(['シ','ツ'])
    btn('同步笔顺').click()
    slider = sel('.pair-control input')
    page.wait_for_function("document.querySelector('.pair-control input').valueAsNumber>120")
    btn('暂停').click()
    btn('明朝体').click()
    expect(sel('.type-specimen>span')).to_have_text(['シ','ツ'])
    btn('黑体').click()
    expect(sel('.type-specimen>span').first).to_have_attribute('data-font','gothic')
    btn('毛笔').click()
    expect(sel('.type-specimen>span').first).to_have_attribute('data-font','brush')
    page.evaluate('document.fonts.ready')
    assert page.evaluate("document.fonts.check('400 55px KanaInk','シツ')")
    btn('手写').click()
    slider.fill('860')
    expect(sel('.pair-accent path[stroke-dasharray]')).to_have_count(2)
    btn('放大练写ツ').click()
    expect(sel('.ink-room')).to_be_visible()
    btn('关闭').click()
    expect(sel('.ink-room')).to_have_count(0)

    def round_trip(answers):
        page.evaluate("played.length=0")
        btn('听词补字').click()
        dlg=sel('.pair-hearing')
        for n in range(len(answers)):
            expect(dlg.locator('.shot-label span').last).to_have_text(f'{n+1} / {len(answers)}')
            gap=dlg.locator('.fill-word').text_content()
            char,word=next((k,v) for k,v in answers.items() if v.replace(k,'　')==gap)
            label=word if word!='イヌ' else 'いぬ'
            page.wait_for_function("id=>played.at(-1)?.endsWith('/'+id+'.wav')",arg=voices[label])
            if n==0:
                dlg.get_by_role('button',name=next(k for k in answers if k!=char),exact=True).click()
                expect(dlg.locator('[role=status]')).to_contain_text('再听')
                dlg.get_by_text('慢速').click()
            dlg.get_by_role('button',name=char,exact=True).click()
            expect(dlg.locator('.fill-word')).to_have_text(word)
            if n==0:
                btn('把这个词加入复习').click()
                assert profile()['savedWords']['contrast-'+word]['word']==word
            if n+1<len(answers):
                page.evaluate("played.length=0")
                btn('听下一个词').click()
            else:
                expect(dlg.get_by_text('这组听完了')).to_be_visible()
                btn('比较下一组').click()
    round_trip({'シ':'ブラシ','ツ':'バケツ'})
    expect(sel('.pair-voice b')).to_have_text(['ソ','ン'])
    page.set_viewport_size({'width':320,'height':686})
    sel('.pair-selector select').select_option(label='片假名　メヌス')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    round_trip({'メ':'メモ','ヌ':'イヌ','ス':'バス'})
    page.set_viewport_size({'width':1366,'height':768})
    sel('.pair-index button').filter(has_text='ねれわ').click()
    page.reload()
    expect(sel('.pair-voice b')).to_have_text(['ね','れ','わ'])
    assert set(profile()['contrastSets'])=={'シツ','メヌス'}
    assert not profile()['kanaMastered']
    expect(sel('.pair-total')).to_contain_text('2 / 24')
    btn('听音选字').click()
    expect(sel('.pair-spread')).to_have_count(0)
    assert not errors,errors
    browser.close()
print(name,'OK paired stroke timing, font changes, handwriting, recorded prompts, saved words and progress')
