import os
from playwright.sync_api import sync_playwright, expect

base=os.getenv('KOTO_URL','http://127.0.0.1:4173/')
name=os.getenv('KOTO_ENGINE','chromium')
with sync_playwright() as p:
    engine=getattr(p,name)
    browser=engine.launch(executable_path=os.getenv('KOTO_BINARY',engine.executable_path))
    page=browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
    page.set_default_timeout(45000)
    expect.set_options(timeout=32000)
    page.add_init_script("""
      localStorage.setItem('kotonoha_atelier_profile_v1', JSON.stringify({
        theme:'washi',kanaMastered:[],stampedDates:[],fsrsCards:{}
      }))
    """)
    view=page.locator('.ink-room')
    box=view.locator('.trace-target')
    caption=view.locator('.ink-instruction')
    def wait_surface():
        expect(view).to_be_visible()
        page.wait_for_function("!document.querySelector('.ink-room').getAnimations().some(a=>a.playState==='running')")
    def click(label):
        view.get_by_text(label,exact=True).first.click()
    def draw(n,reverse=False):
        points=view.locator('.ink-sample path').nth(n-1).evaluate("""p=>{
          const b=document.querySelector('.ink-room .trace-target').getBoundingClientRect();
          return Array.from({length:19},(_,i)=>{
            const {x,y}=p.getPointAtLength(p.getTotalLength()*i/18);
            return [b.x+x*b.width/109,b.y+y*b.height/109];
          });
        }""")
        if reverse:points.reverse()
        page.mouse.move(*points[0])
        page.mouse.down()
        for pt in points[1:]:page.mouse.move(*pt)
        page.mouse.up()
    page.goto(base+'#learn/1')
    page.get_by_text('写一遍「あ」',exact=True).click()
    wait_surface()
    draw(1,True)
    expect(caption).to_contain_text('反的')
    click('撤销')
    draw(2)
    expect(caption).to_contain_text('更像字帖的第 2 笔')
    click('撤销')
    for i in (1,2,3):
        draw(i)
        expect(view.locator('.pen-count')).to_have_text(f'已写 {i} 笔')
    expect(caption).to_contain_text('写完 3 笔')
    click('叠看')
    expect(caption).to_contain_text('起收和走向')
    click('回放笔迹')
    expect(view.locator('.brush-replay path')).to_have_count(3)
    expect(view.locator('.brush-replay')).to_have_count(0)
    click('默写')
    expect(view.locator('h2')).not_to_contain_text('あ')
    expect(view.get_by_text('听读音',exact=True)).to_be_visible()
    expect(view.locator('.brush-start')).to_have_count(0)
    expect(view.locator('.ink-sequence')).to_have_count(0)
    expect(box.locator('path')).to_have_count(4)
    page.keyboard.press('Escape')
    expect(view).to_have_count(0)
    page.get_by_text('写一遍「あ」',exact=True).click()
    wait_surface()
    expect(view.locator('.pen-count')).to_have_text('已写 3 笔')
    view.get_by_label('关闭').click()
    page.locator('.write-kana a').click()
    expect(page).to_have_url(base+'#kana/a/kata')
    expect(page.locator('.read-letter b')).to_have_text('ア')
    page.locator('.brush-open').click()
    wait_surface()
    expect(view.locator('.pen-count')).to_have_text('已写 0 笔')
    draw(1)
    expect(caption).to_contain_text('第 2 笔')
    page.keyboard.press('Escape')
    small=page.locator('.writing-pad .trace-target')
    expect(small.locator('path[stroke=currentColor]')).to_have_count(1)
    page.get_by_label('撤销一笔').click()
    expect(small.locator('path[stroke=currentColor]')).to_have_count(0)
    page.goto(base+'#kana/shi/kata')
    page.locator('.brush-open').click()
    wait_surface()
    expect(caption).to_contain_text('往右上挑')
    view.get_by_label('看第3笔',exact=True).click()
    expect(view.locator('.brush-replay')).to_have_count(1)
    expect(view.locator('.brush-replay')).to_have_count(0)
    expect(view.locator('.ink-index')).to_contain_text('第 3 笔')
    expect(view.get_by_text('清空',exact=True)).to_be_disabled()
    page.keyboard.press('Escape')
    page.goto(base+'#kanji/雪')
    page.locator('.brush-open').click()
    wait_surface()
    expect(view.locator('.ink-sequence button')).to_have_count(11)
    for w,h in ((1440,960),(768,1024),(844,390),(667,375),(320,640),(390,844)):
        page.set_viewport_size({'width':w,'height':h})
        assert view.evaluate("""el=>el.scrollWidth<=el.clientWidth+1&&
            Math.abs(el.querySelector('.trace-target').getBoundingClientRect().width-
                     el.querySelector('.trace-target').getBoundingClientRect().height)<1"""),w
    box.click()
    expect(caption).to_contain_text('只留下一个点')
    click('清空')
    click('全字笔顺')
    expect(view.locator('.brush-replay path')).to_have_count(11)
    click('停止')
    expect(view.locator('.brush-replay')).to_have_count(0)
    page.keyboard.press('Escape')
    page.goto(base+'#kanji/餅')
    expect(page.locator('.han-heading')).to_contain_text('字典 14 画 · 字帖分 15 笔')
    expect(page.locator('.writing-pad .shot-label').first).to_contain_text('15 / 15 笔')
    browser.close()
    assert not errors,errors
    print(name,'OK handwriting guidance, order, direction, replay, size changes, lesson, kana and kanji')
