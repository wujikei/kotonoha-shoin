"""Exercise the stock, toc, range loading, woodcuts, and reading positions in a fresh profile."""
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
import json,os
base=os.getenv('KOTO_URL','http://127.0.0.1:4173/')
total=len(json.loads(Path('src/data/editions.json').read_bytes()))
assert total>=156
with sync_playwright() as p:
    engine = getattr(p,os.getenv('KOTO_ENGINE','chromium'))
    browser=engine.launch(executable_path=os.getenv('KOTO_BINARY',engine.executable_path))
    page=browser.new_page(viewport={'width':390,'height':855})
    page.set_default_timeout(48000 if engine.name=='webkit' else 14000)
    errors=[]
    responses=[]
    expect.set_options(timeout=23000 if engine.name=='webkit' else 5400)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:responses.append((r.url,r.status,r.headers.get('content-length'))) if '/books/'in r.url else None)
    goto=lambda hash:page.goto(base+'#reading/'+hash,wait_until='domcontentloaded')
    def click(label):page.get_by_label(label,exact=True).first.click()
    def txt(t):page.get_by_text(t,exact=True).first.click()
    body=page.locator('.original-lines')
    goto('all')
    inp=page.get_by_label('搜索书架')
    inp.fill('宫泽贤治')
    expect(page.locator('.book-entry').first).to_contain_text('宮沢賢治')
    inp.fill('ギンガテツドウ')
    expect(page.locator('.book-entry')).to_have_count(1)
    inp.fill('Akutagawa')
    expect(page.locator('.book-entry').first).to_contain_text('芥川')
    inp.fill('')
    print(engine.name,'search OK')
    txt('诗歌')
    page.locator('.book-main').first.click()
    expect(body).to_be_visible()
    page.locator('.read-bar a').first.click()
    expect(page.get_by_role('button',name='诗歌',exact=True)).to_have_attribute('aria-pressed','true')
    goto('book/sand/3')
    expect(body).to_be_visible()
    assert body.locator('p').first.inner_text().count('\n')>=2
    goto('book/hokuetsu/264')
    expect(page.locator('.type-sort')).to_have_count(3)
    goto('book/yoake')
    expect(body).to_contain_text('木曾路')
    click('目录与跳页')
    txt('最后一页')
    expect(body).to_contain_text('第二部――終')
    goto('book/sangoku/1900')
    expect(page.locator('.leaf-top')).to_contain_text('図南')
    expect(body.locator('p').first).to_be_visible()
    entries=[(status,size)for url,status,size in responses if any(s in url for s in ('/books/sangoku.json','/books/sangoku.idx'))]
    assert entries, 'did not load text'
    if ':4173/' in base: assert entries[0][0]==206 and int(entries[0][1])<170000,entries
    click('添加此页书签')
    print(engine.name,'range start',entries)
    click('目录与跳页')
    page.locator('.volume-index select').select_option(label='桃園の巻')
    page.locator('.toc button').first.click()
    expect(page.locator('.leaf-top')).to_contain_text('桃園の巻')
    click('本书书签')
    page.locator('.toc button').first.click()
    expect(page.locator('.leaf-top')).to_contain_text('図南')
    click('书内搜索')
    page.get_by_label('搜索全书').fill('三国は、晋一国')
    page.locator('.matches button').first.click()
    expect(body.locator('mark').first).to_be_visible()
    assert body.locator('mark').all_text_contents()==['三国は、','晋','一国']
    goto('book/ugetsu/140')
    expect(body.locator('.note-key').first).to_be_visible()
    body.locator('.note-key button').first.click()
    expect(page.locator('.endnote-pane')).to_be_visible()
    txt('接着读')
    page.locator('.twin-cut').click()
    expect(page.locator('.leaf-top')).to_contain_text('現代語訳')
    page.locator('.twin-cut').click()
    expect(page.locator('.leaf-top')).to_contain_text('校注')
    print(engine.name,'endnotes OK')
    goto('book/winter')
    expect(body.locator('.woodcut-figure img').first).to_be_visible()
    click('目录与跳页')
    page.locator('.plate-selector button').last.click()
    rows=page.locator('.plate-browser button')
    assert rows.count()>=27
    rows.last.click()
    pic=body.locator('.woodcut-figure img').last
    expect(pic).to_be_visible()
    assert pic.evaluate('(el)=>el.decode().then(()=>el.naturalWidth>300)')
    click('阅读设置')
    txt('竖排')
    page.keyboard.press('Escape')
    expect(page.locator('.tategaki-book')).to_be_visible()
    assert page.evaluate('document.body.scrollWidth<=innerWidth')
    assert not errors,errors[:3]
    if engine.name=='chromium':
        goto('all')
        for w in [320,390,820,1440]:
            page.set_viewport_size({'width':w,'height':870})
            for n in range(1,(total+19)//20+1):
                if n==1:
                    goto('all/全部/1/covers')
                else:
                    page.get_by_label('下一排书架',exact=True).click()
                expect(page.locator('.stock-count span')).to_have_text(f'{(n-1)*20+1}–{min(n*20,total)} / {total} 册')
                page.evaluate('document.fonts.ready')
                assert page.evaluate('document.body.scrollWidth<=innerWidth'),(w,n)
                clipped=page.locator('.jacket:not(.block-print)').evaluate_all("""list=>list.flatMap(el=>{
                const t=el.querySelector('strong'),b=el.querySelector('span');
                const title=t.getBoundingClientRect(),pic=el.querySelector('img').getBoundingClientRect(),box=el.getBoundingClientRect();
                if (title.right>box.right+1||title.left<box.left-1||title.bottom>box.bottom+1||
                   (!el.classList.contains('slip') && !el.classList.contains('band') && title.bottom>pic.y+1)||
                   b.getBoundingClientRect().right>box.right+1)
                   return [t.innerText]
                return []})""")
                assert not clipped,('cut-off',w,n,clipped)
    print(engine.name,'catalog, chapter, search, variants, plate, vertical, bookmarks OK. Part:',entries)
    browser.close()
