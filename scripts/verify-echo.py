import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base=os.getenv('KOTO_URL','http://127.0.0.1:4173/')
name=os.getenv('KOTO_ENGINE','chromium')
audio=json.loads(Path('src/data/lanternAudio.json').read_bytes())[0]
with sync_playwright() as p:
    engine=getattr(p,name)
    browser=engine.launch(executable_path=os.getenv('KOTO_BINARY',engine.executable_path))
    page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
    page.set_default_timeout(18000)
    expect.set_options(timeout=12000)
    page.add_init_script("""
        const key='kotonoha_atelier_profile_v1';
        if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({
            theme:'ukiyo',kanaMastered:['あ'],fsrsCards:{},stampedDates:[],lessons:[1],currentLesson:2
        }));
        window.heard=[];
        const play=HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play=function(...args){
            heard.push(this);
            return play.apply(this,args);
        };
    """)
    def click(s):
        page.get_by_text(s,exact=True).first.click()
    def playing(s):
        page.wait_for_function('() => {const a=heard.at(-1);return a&&!a.paused&&('+s+');}')
    page.goto(base+'#learn/continue',wait_until='domcontentloaded')
    expect(page.locator('.lesson-kicker')).to_contain_text('第 2 课')
    expect(page).to_have_url(base+'#learn/2')
    page.goto(base+'#learn')
    click('课外一句')
    expect(page.locator('.echo h1')).to_have_text('眼睛里的刺')
    expect(page.locator('.echo-study')).to_contain_text('收住')
    click('收起词解')
    expect(page.locator('.echo-study ul')).to_have_count(0)
    click('慢速')
    click('听原句')
    start=audio['starts'][2]/1000
    end=audio['starts'][3]/1000
    playing(f'a.currentTime>={start-.015}&&a.currentTime<{end}&&a.playbackRate<1')
    assert page.evaluate('heard.at(-1).src').endswith(audio['voice']+'.wav')
    page.evaluate('t=>heard.at(-1).currentTime=t',end-.35)
    page.wait_for_function('heard.at(-1).paused')
    assert abs(page.evaluate('heard.at(-1).currentTime')-end)<.27
    page.locator('.echo-options').get_by_text('お',exact=True).click()
    expect(page.locator('.echo-result')).to_contain_text('再听听')
    page.locator('.echo-options').get_by_text('あ',exact=True).click()
    expect(page.locator('.echo-line mark')).to_have_text('あっ')
    expect(page.locator('.echo-line')).to_contain_text('连滚带爬')
    page.locator('.echo-links a').first.click()
    expect(page.locator('.lantern-timeline span').last).to_have_text('3 / 11 句')
    page.go_back()
    expect(page.locator('.echo nav a').first).to_have_attribute('aria-label','第 1 课 · 已答对')
    page.locator('.echo-mount').click()
    expect(page.locator('.print-lens img')).to_be_visible()
    page.get_by_role('button',name='关闭').click()
    page.locator('.echo>header>a').click()
    expect(page.locator('[href="#learn/echo/2"]')).to_contain_text('1 / 5')
    page.set_viewport_size({'width':320,'height':640})
    page.goto(base+'#learn/echo/26')
    expect(page.locator('.echo h1')).to_contain_text('福井市')
    expect(page.locator('.echo-study')).to_contain_text('あいませんか')
    click('听原句')
    playing('a.currentTime>.05')
    click('提议再见一面')
    expect(page.locator('.echo-line mark')).to_have_text('会いませんか')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    click('到现场接话')
    expect(page.locator('.talk')).to_have_attribute('data-city','18201')
    page.goto(base+'#vault')
    expect(page.locator('[href="#learn/echo/2"]')).to_contain_text('2 / 40')
    page.reload()
    expect(page.locator('[href="#learn/echo/2"]')).to_contain_text('2 / 40')
    page.set_viewport_size({'width':1280,'height':720})
    page.goto(base+'#learn/echo/40')
    click('看原句')
    expect(page.locator('.echo-line mark')).to_have_text('二匹の狐')
    expect(page.locator('.echo article footer a').last).to_have_attribute('href','#reading/book/e-momotaro/2')
    assert not errors,errors
    browser.close()
    print(name,'OK: story timing, local talk, independent progress, cross-links')
