from datetime import date,timedelta
from pathlib import Path
import json,os
from playwright.sync_api import sync_playwright,expect

data=json.loads(Path('src/data/solar.json').read_bytes())
start=data['year']
days=[date(1970,1,1)+timedelta(days=n) for n in data['days']]
for n in range(0,len(days),72):
    assert days[n].year==start+n//72 and days[n].month==2
# NAOJ 2025–2027 暦要項, JST; entries after winter solstice may belong to the next Gregorian year.
for year,expected in enumerate(["0105 0120 0203 0218 0305 0320 0404 0420 0505 0521 0605 0621 0707 0722 0807 0823 0907 0923 1008 1023 1107 1122 1207 1222","0105 0120 0204 0219 0305 0320 0405 0420 0505 0521 0606 0621 0707 0723 0807 0823 0907 0923 1008 1023 1107 1122 1207 1222","0105 0120 0204 0219 0306 0321 0405 0420 0506 0521 0606 0621 0707 0723 0808 0823 0908 0923 1008 1024 1108 1122 1207 1222"],2025):
    assert ' '.join(d.strftime('%m%d') for d in days[::3] if d.year==year)==expected
terms=json.loads(Path('src/data/saijiki.json').read_bytes())
leaves=[leaf for t in terms for leaf in t['leaves']]
assert len(leaves)==72 and len({leaf['photo']['cid'] for leaf in leaves})==72
assert len({leaf['photo']['region']for leaf in leaves})==47
assert all(leaf['example'].count(leaf['answer'])==1 for leaf in leaves)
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
    page.goto(base+'#home')
    page.locator('.late-shelf').scroll_into_view_if_needed()
    page.locator('.day-stamp').click()
    expect(page.locator('.season-mast a[aria-current=date]')).to_be_visible()
    click('全年目录')
    expect(page.locator('.term-picker>div>a')).to_have_count(18)
    page.locator('.term-picker nav button').first.click()
    page.locator('.term-picker>div>a').first.click()
    expect(page.locator('.season-title h1')).to_have_text('東風解凍')
    click('上一候')
    expect(page.locator('.season-title h1')).to_have_text('鶏始乳')
    page.get_by_label('看风景原图').click()
    page.wait_for_function("document.querySelector('.season-full img')?.naturalWidth>1000")
    page.keyboard.press('Escape')
    expect(page.locator('.season-full')).to_have_count(0)
    for i,leaf in enumerate(leaves,1):
        if engine.name!='chromium' and i not in [1,11,18,19,29,36,38,42,54,57,61,65,72]:continue
        w=[320,390,768,1083,1380][(i//5)%5] if engine.name=='chromium' else [345,1180][i%2]
        page.set_viewport_size({'width':w,'height':800})
        page.evaluate("i=>location.hash='#season/2026/'+i",i)
        expect(page.locator('.season-title h1')).to_have_text(leaf['name'])
        page.wait_for_function("pid=>{let im=document.querySelector('.season-print img');return im?.src.endsWith(pid)&&im.naturalWidth>1000}",arg=leaf['photo']['src'])
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(i,w)
        assert page.locator('.landscape-where').get_attribute('href')=='#atlas/'+leaf['photo']['cid']
        if i in (1,11,61,65):
            page.locator('.season-listen header button').click()
            page.locator('.season-answers').get_by_text(leaf['options'][0],exact=True).click()
            expect(page.locator('.season-reveal span')).to_contain_text('再听一遍')
            page.locator('.season-answers').get_by_text(leaf['answer'],exact=True).click()
            expect(page.locator('.season-solution')).to_contain_text(leaf['meaning'])
            assert page.locator('.season-listen p').text_content()==leaf['example']
            click('再练一次')
            click('看原句')
            expect(page.locator('.season-solution')).to_contain_text(leaf['reading'])
    assert not errors,errors[:3]
    browser.close()
    print(engine.name, 'solar terms, illustrations, calendar navigation, listening and retry OK')
