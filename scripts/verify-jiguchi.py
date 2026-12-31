"""Walk every Jiguchi panel through the shelf, original plates, glyph quiz and word review."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.getenv('KOTO_URL', 'http://127.0.0.1:4173/')
name = os.getenv('KOTO_ENGINE', 'chromium')
panels = json.loads(Path('src/data/jiguchi.json').read_bytes())
voices = json.loads(Path('src/data/speech.json').read_bytes())
for file in Path('src/data/extraSpeech').glob('*.json'):
    voices.update(json.loads(file.read_bytes()))
with sync_playwright() as p:
    engine = getattr(p, name)
    browser = engine.launch(executable_path=os.getenv('KOTO_BINARY', engine.executable_path))
    page = browser.new_page(viewport={'width':390,'height':844}, has_touch=True)
    page.set_default_timeout(45000 if name=='webkit' else 18000)
    expect.set_options(timeout=18000)
    errors = []
    page.on('pageerror', lambda e:errors.append(str(e)))
    page.on('response', lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
    page.add_init_script("""window.played=[];
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){played.push(this.src);return play.call(this)};""")
    sel = page.locator
    btn = lambda label:page.get_by_role('button', name=label, exact=True)
    profile = lambda:page.evaluate("JSON.parse(localStorage.kotonoha_atelier_profile_v1)")
    def fit():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),page.url
        title, mode = (sel(s).bounding_box() for s in ('.leaf-top>span','.ji-mode'))
        assert title['x']+title['width']<=mode['x']+1,(title,mode)
    def sound(control,word):
        page.evaluate('played.length=0')
        control.click()
        page.wait_for_function("file=>played.some(s=>s.endsWith('/'+file+'.wav'))",arg=voices[word])
    page.goto(base+'#reading/all',wait_until='domcontentloaded')
    page.get_by_label('搜索书架').fill('ジグチ')
    expect(sel('.book-entry')).to_have_count(1)
    sel('.book-main').first.click()
    expect(sel('.ji-jacket h2')).to_have_text('ぢぐち')
    fit()
    btn('翻开第一格').click()
    seen=0
    for n in range(2,8):
        entries=[p for p in panels if p['page']==n]
        expect(sel('.reader-count')).to_contain_text(f'{n} / 8')
        expect(sel('.ji-locator>div button')).to_have_count(len(entries))
        if n==5:
            page.set_viewport_size({'width':1360,'height':900})
        if n==7:
            page.set_viewport_size({'width':320,'height':690})
        fit()
        for i,row in enumerate(entries):
            sel('.ji-locator>div button').nth(i).click()
            marks=sel('.ji-slip .ji-letters button')
            expect(marks).to_have_text([c[0] for c in row['letters']])
            frame=sel('.ji-frame[aria-pressed=true]')
            expect(frame).to_be_visible()
            page.wait_for_function("document.querySelector('.ji-frame[aria-pressed=true] img')?.naturalWidth===6048")
            x,y,w,h=row['box']
            for j,(c,u,v,a,b) in enumerate(row['letters']):
                box=frame.bounding_box()
                frame.click(position={'x':(u+a/2-x)*box['width']/w,'y':(v+b/2-y)*box['height']/h})
                expect(marks.nth(j)).to_have_attribute('aria-pressed','true')
                expect(sel('.ji-detail b')).to_have_text(c)
                seen+=1
            marks.first.click()
            expect(marks.first).to_have_attribute('aria-pressed','true')
            sel('.ji-open').click()
            expect(sel('.ji-hear button')).to_have_count(2)
            if name=='chromium' or n==6 and i==1:
                for audio in sel('.ji-hear button').all():
                    sound(audio,audio.locator('b').text_content())
                sound(sel('.ji-word button').first,sel('.ji-word b').text_content())
            if n==6 and i==1:
                expect(sel('.ji-hear em')).to_have_text(['は','か'])
                btn('加入复习').click()
                assert profile()['savedWords']['read-鬼-おに']['meaning']=='鬼；妖怪'
            if n==6 and i==0:
                expect(sel('a.ji-walk')).to_have_attribute('href','#atlas/28207')
            fit()
        btn('原幅').click()
        expect(sel('.scan-stage img')).to_have_attribute('src','/facsimile/jiguchi/00'+str(n)+'.jpg')
        if n==6:
            btn('放大图版').click()
            expect(sel('.scan-stage')).to_have_attribute('data-view','detail')
        btn('读画').click()
        btn('认一字').click()
        expect(sel('dialog .ji-letters button')).to_have_count(3)
        sel('dialog .ji-letters button').first.click()
        expect(sel('dialog [data-hit=true]')).to_have_count(1)
        answer=sel('dialog [data-hit=true]').text_content()
        btn('回画中看').click()
        expect(sel('.ji-detail b')).to_have_text(answer)
        btn('下一页').click()
    expect(sel('.reader-count')).to_contain_text('8 / 8')
    assert seen==121
    sel('.ji-source').click()
    expect(sel('dialog')).to_contain_text('doi:10.20676/00000340')
    expect(sel('dialog')).not_to_contain_text('NDL')
    btn('关闭').click()
    btn('上一页').click()
    btn('添加此页书签').click()
    page.reload(wait_until='domcontentloaded')
    expect(sel('.reader-count')).to_contain_text('7 / 8')
    expect(btn('移除此页书签')).to_be_visible()
    assert not errors,errors[:3]
    print(name,'OK Jiguchi: 8 frames, 20 panels, 121 letter hits, playback, quiz, FSRS and restored bookmark')
    browser.close()
