"""End-to-end import tests with locally constructed, non-networked documents."""
from io import BytesIO
import os
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from playwright.sync_api import sync_playwright, expect

base = os.getenv('KOTO_URL', 'http://127.0.0.1:4173/')
screens = Path('.work/qa')
screens.mkdir(parents=True,exist_ok=True)
def epub(repack=False):
    buffer=BytesIO()
    with ZipFile(buffer, 'w', ZIP_DEFLATED) as z:
        if repack: z.writestr('generated.txt','repacked')
        z.writestr('META-INF/container.xml', '<container><rootfiles><rootfile full-path="OEBPS/package.opf"/></rootfiles></container>')
        z.writestr('OEBPS/package.opf', '''<package xmlns="http://www.idpf.org/2007/opf">
          <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>潮のむこう</dc:title><dc:creator>青山 風</dc:creator></metadata>
          <manifest>
            <item id="second" href="text/last%20page.xhtml" media-type="application/xhtml+xml"/>
            <item id="first" href="text/初.xhtml" media-type="application/xhtml+xml"/>
          </manifest>
          <spine><itemref idref="first"/><itemref idref="second"/></spine>
        </package>''')
        z.writestr('OEBPS/text/初.xhtml', '''<html xmlns="http://www.w3.org/1999/xhtml"><head><title>潮のむこう</title></head>
          <body><h2>波の音</h2><p><ruby>海<rp>（</rp><rt>うみ</rt><rp>）</rp></ruby>が見えます。<br/>船はどこですか。</p>
          <img src="https://external.invalid/never.jpg"/><script>window.shouldNotRun=true</script></body></html>''')
        z.writestr('OEBPS/text/last page.xhtml','<html><body><h1>夜の船</h1><p>家に帰りました。</p></body></html>')
    return buffer.getvalue()

with sync_playwright() as p:
    engine = getattr(p,os.getenv('KOTO_ENGINE','chromium'))
    browser=engine.launch(executable_path=os.getenv('KOTO_BINARY',engine.executable_path))
    page=browser.new_page(viewport={'width':390,'height':844}, has_touch=True)
    page.set_default_timeout(15000)
    expect.set_options(timeout=12000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('request',lambda r: errors.append(r.url) if 'external.invalid' in r.url else None)
    def click(s): page.get_by_text(s,exact=True).first.click()
    def button(s): return page.get_by_role('button',name=s,exact=True)
    def add(name,data):
        page.locator('input[type=file]').set_input_files(dict(name=name,mimeType='application/octet-stream',buffer=data))
        expect(page.locator('.import-notice')).not_to_contain_text('正在编排')
    def shot(name):
        if not os.getenv('KOTO_SCREEN'):return
        page.wait_for_timeout(480)
        page.screenshot(path=screens/(name+'.png'))
    page.goto(base+'#reading/local')
    button('选择文件').wait_for()
    expect(button('选择文件')).to_be_enabled()
    add('empty.txt',b'')
    expect(page.locator('.import-notice')).to_contain_text('没有找到')
    add('bad.epub',b'not a zip')
    expect(page.locator('.import-notice')).to_contain_text('EPUB')
    add('試験.epub',epub())
    expect(page.locator('.import-notice')).to_contain_text('潮のむこう')
    click('打开阅读')
    expect(page.locator('.original-lines rt')).to_have_text('うみ')
    expect(page.locator('.original-lines p')).to_have_count(3)
    assert not page.evaluate('Boolean(window.shouldNotRun)')
    button('目录与跳页').click()
    expect(page.locator('.toc button')).to_have_count(2)
    click('最后一页')
    expect(page.locator('.original-lines')).to_contain_text('家に帰りました。')
    button('添加此页书签').click()
    page.reload()
    expect(button('移除此页书签')).to_be_visible()
    button('书内搜索').click()
    page.get_by_label('搜索全书').fill('海が')
    page.locator('.matches button').click()
    expect(page.locator('.original-lines mark')).to_have_count(2)
    button('本书书签').click()
    page.locator('.toc button').click()
    expect(page.locator('.original-lines')).to_contain_text('家に帰りました。')
    click('书架')
    button('收藏潮のむこう').click()
    click('我的收藏')
    expect(page.locator('.owned')).to_have_count(1)
    click('本地藏书')
    add('2.epub',epub(True))
    expect(page.locator('.import-notice')).to_contain_text('已有')
    expect(page.locator('.owned')).to_have_count(1)
    raw='第一章　雪の朝\r\n　｜雪《ゆき》の日です。遠くに山《やま》が見えます。\r\n第二章　海辺で\r\n'+('星が明るい。'*320)+'\r\n帰りましょう。'
    add('雪の朝.txt',raw.encode('shift_jis'))
    expect(page.locator('.owned')).to_have_count(2)
    shot('localm')
    page.set_viewport_size({'width':1380,'height':900})
    shot('local')
    click('打开阅读')
    expect(page.locator('.original-lines rt')).to_have_text(['ゆき','やま'])
    button('目录与跳页').click()
    expect(page.locator('.toc button')).to_have_count(2)
    click('最后一页')
    expect(page.locator('.original-lines')).to_contain_text('帰りましょう。')
    page.locator('header .wordmark').click()
    page.locator('.late-shelf').scroll_into_view_if_needed()
    expect(page.locator('.stamp-row')).to_be_visible()
    expect(page.locator('.featured-book h3')).to_have_text('雪の朝')
    page.locator('.featured-book').click()
    expect(page.locator('.original-lines')).to_contain_text('帰りましょう。')
    click('书架')
    for title in ('潮のむこう','雪の朝'):
        button('移除《'+title+'》').click()
        click('取消')
        button('移除《'+title+'》').click()
        click('确认移除')
        expect(button('移除《'+title+'》')).to_have_count(0)
    page.reload()
    expect(button('选择文件')).to_be_enabled()
    expect(page.locator('.owned')).to_have_count(0)
    state=page.evaluate('JSON.parse(localStorage.kotonoha_atelier_profile_v1)')
    assert state['bookPages']==state['bookmarks']=={} and not state['lastBook'] and not state['favorites']
    assert not errors,errors
    print(engine.name,'TXT, EPUB, book order, ruby, search, resume, favorites, duplicate, delete, invalid files OK')
    browser.close()
