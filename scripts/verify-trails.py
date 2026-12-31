import os,re
from playwright.sync_api import sync_playwright,expect

base=os.getenv('KOTO_URL','http://127.0.0.1:4173/')
with sync_playwright() as p:
    engine=getattr(p,os.getenv('KOTO_ENGINE','chromium'))
    browser=engine.launch(executable_path=os.getenv('KOTO_BINARY',engine.executable_path))
    page=browser.new_page(viewport={'width':320,'height':700},reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:errors.append((r.url,r.status)) if r.status>=400 else None)
    page.set_default_timeout(26000)
    expect.set_options(timeout=20000)
    def click(name):page.get_by_text(name,exact=True).first.click()
    from pathlib import Path
    import json
    view=page.locator('.atlas-journal')
    page.goto(base+'#atlas/trail')
    expect(view.locator('h1')).to_have_text('主题行旅')
    total=view.locator('.walk-index section').count()
    assert total>=14
    view.locator('.walk-filter').get_by_text('文学',exact=True).click()
    assert 2<=view.locator('.walk-index section').count()<total
    view.locator('.walk-index a[href="#atlas/trail/fuji"]').click()
    expect(view.locator('.walk-stops li')).to_have_count(3)
    view.locator('.ear-open').click()
    sound=view.locator('.ear-sound button').first
    options=view.locator('.ear-options button')
    expect(options).to_have_count(3)
    expect(options.first).to_be_disabled()
    sound.click()
    expect(options.first).to_be_enabled()
    data=json.loads(Path('public/atlas/field/19.json').read_bytes())
    choices={e['sentence'][1]:e['sentence'][2] for e in data.values()}
    for i in range(4):
        click('看假名')
        correct=choices[view.locator('.ear-transcript').inner_text()]
        for j in range(3):
            b=options.nth(j)
            if (b.inner_text()==correct)==(i>0):
                b.click()
                break
        result=view.locator('.ear-answer')
        expect(result).to_be_focused()
        expect(result.locator('b')).to_contain_text('答对了' if i else '正确句意')
        expect(options.first).to_be_disabled()
        assert view.evaluate('p=>p.scrollWidth<=p.clientWidth+1')
        next_button=result.locator('button')
        expect(next_button).to_have_text('下一句' if i<2 else '看回顾')
        next_button.click()
        if i==2:
            expect(view.locator('.walk-entrances a')).to_have_count(3)
            click('只重练 1 句')
    expect(view.locator('.walk-entrances a')).to_have_count(1)
    expect(view).to_contain_text('全程再听一次')
    page.reload()
    expect(view.locator('.ear-log span')).to_have_text('第 1 句 · 共 3 句')
    view.locator('.atlas-shelfmark a').first.click()
    expect(view.locator('.ear-open small')).to_have_text('读懂 3 / 3 句')
    view.locator('.walk-stops li').nth(1).locator('a').click()
    links=view.locator('.walk-edition a')
    expect(links).to_have_count(2)
    expect(links.last).to_have_attribute('href',re.compile('#reading/book/fuji/22/atlas/19430'))
    links.last.click()
    expect(page.locator('.reader')).to_be_visible()
    assert not errors,errors
    print(engine.name,'OK',total,'walks, audio gate, wrong, review, persist, literature')
    browser.close()
