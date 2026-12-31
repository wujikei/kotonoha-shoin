import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base=os.getenv('KOTO_URL','http://127.0.0.1:4173/')
name=os.getenv('KOTO_ENGINE','chromium')
audio=json.loads(Path('src/data/speech.json').read_bytes())
for file in Path('src/data/extraSpeech').glob('*.json'):
    audio.update(json.loads(file.read_bytes()))

with sync_playwright() as p:
    engine=getattr(p,name)
    browser=engine.launch(executable_path=os.getenv('KOTO_BINARY',engine.executable_path))
    page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
    page.set_default_timeout(26000)
    expect.set_options(timeout=12000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
    page.clock.set_fixed_time('2026-12-31T15:03:00Z')
    page.add_init_script("""
      const key='kotonoha_atelier_profile_v1';
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({
        theme:'washi',kanaMastered:[],stampedDates:[],fsrsCards:{},atlasLines:['19430']
      }));
      window.heard=[];
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(...args){
        heard.push(this);
        return play.apply(this,args);
      };
    """)
    def city(text):
        expect(page.locator('.day-where b')).to_have_text(text)
        expect(page.locator('.day-question')).to_be_visible()
    def arrow(name):
        page.locator('.day-tools').get_by_label(name).click()
    def records():
        return page.evaluate("JSON.parse(localStorage.getItem('kotonoha_atelier_profile_v1')).atlasLines")
    def layout(w):
        page.set_viewport_size({'width':w,'height':844})
        assert page.evaluate("""()=>['.daybook','.day-tools','.day-plate header','.day-voices','.day-answers'].every(s=>{
            const el=document.querySelector(s);
            return el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth
        })"""),w
    page.goto(base+'#home')
    page.wait_for_function("document.fonts.status==='loaded'")
    page.locator('.late-shelf').evaluate('node=>node.scrollIntoView()')
    page.locator('.window-day').click(timeout=50000)
    city('銚子市')
    page.locator('.day-date').click()
    page.wait_for_function('heard.length>=2&&heard.at(-1).currentTime>0')
    for i,reading in enumerate(['いちがつ','ついたち']):
        assert page.evaluate('i=>heard[i].src',i).endswith(audio[reading]+'.wav')
    arrow('前一天')
    city('男鹿市')
    page.wait_for_function("document.querySelector('.day-image img')?.naturalWidth>0")
    expect(page.locator('.day-answers button').first).to_be_disabled()
    page.locator('.day-voices [aria-pressed]').click()
    page.wait_for_function('heard.length>=3&&!heard.at(-1).paused&&heard.at(-1).playbackRate<1')
    assert page.evaluate('heard.at(-1).src').endswith(audio['外から大きな声が聞こえます。']+'.wav')
    page.locator('.day-answers button').filter(has_text='里屋').click()
    expect(page.locator('.day-feedback')).to_contain_text('再选一次')
    assert records()==['19430']
    page.locator('.day-answers button').filter(has_text='屋外').click()
    expect(page.locator('.day-feedback')).to_contain_text('答对了')
    expect(page.locator('.day-script')).to_contain_text('そとから')
    page.wait_for_function("JSON.parse(localStorage.getItem('kotonoha_atelier_profile_v1')).atlasLines.includes('05206')")
    assert set(records())=={'19430','05206'}
    expect(page.locator('.day-edition')).to_contain_text('159')
    page.locator('.day-feedback a').click()
    city('銚子市')
    assert page.evaluate('scrollY')==0
    arrow('前一天')
    city('男鹿市')
    page.wait_for_function("document.querySelector('.day-image img')?.naturalWidth>0")
    page.reload(wait_until='domcontentloaded')
    city('男鹿市')
    page.locator('.day-tools button').click()
    expect(page.locator('.month-cities a[aria-current] svg')).to_have_count(1)
    page.locator('.calendar-index nav button').nth(1).click()
    expect(page.locator('.month-cities a')).to_have_count(29)
    page.locator('.month-cities a').last.click()
    city('下諏訪町')
    page.locator('.day-voices [aria-expanded]').click()
    page.locator('.day-answers button').filter(has_text='あと十分です').click()
    expect(page.locator('.day-feedback')).to_contain_text('答对了')
    arrow('前一天')
    expect(page).to_have_url(base+'#atlas/day/0228')
    arrow('后一天')
    expect(page).to_have_url(base+'#atlas/day/0301')
    page.clock.set_fixed_time('2028-02-27T18:04:00Z')
    page.goto(base+'#atlas/day')
    page.wait_for_function("document.querySelector('.day-image img')?.naturalWidth>0")
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('.day-date')).to_have_attribute('aria-label','听日期：2月28日')
    arrow('后一天')
    city('下諏訪町')
    arrow('后一天')
    expect(page).to_have_url(base+'#atlas/day/0301')
    page.goto(base+'#atlas/day/0231')
    expect(page.locator('.day-date')).to_have_attribute('aria-label','听日期：2月28日')
    page.goto(base+'#atlas/day/1227')
    city('武蔵野市')
    for w in (1440,925,768,390,360,320):
        layout(w)
    assert not page.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('/terrain'))")
    page.locator('.day-leaf footer a').last.click()
    expect(page).to_have_url(base+'#atlas/13203/learn')
    expect(page.locator('.atlas-ground')).to_be_attached()
    browser.close()
    assert not errors,errors
    print(name,'OK: JST, date audio, new year, feedback, save, leap days, layouts, map')
