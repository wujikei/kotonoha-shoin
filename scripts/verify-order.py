"""Exercise study → questions → reorder, including a misplaced ending and recovery."""
import json
import os
import re
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.getenv('KOTO_URL', 'http://127.0.0.1:4173/')
root = Path(__file__).resolve().parents[1]
lesson_script = r"""
require('node:module').registerHooks({resolve(s,ctx,next) {
  return next(s.startsWith('.') && !/\.(ts|json)$/.test(s) ? s+'.ts':s, ctx)
}});
const {lessonData}=require('./src/data/lessonData.ts');
const {wordPages}=require('./src/data/lessonWords.ts');
const {orderGuide}=require('./src/data/orderGuide.ts');
const voice=require('./src/data/speech.json');
console.log(JSON.stringify(lessonData.map((l,i)=>[
  l.quiz.map(q=>q[1]),l.pieces,orderGuide[i].map(([,h])=>h),
  (i===10 ? l.pieces : [wordPages[i].variation?.[0] ?? l.reading]).map(r=>voice[r]),
])));
"""
cases = json.loads(subprocess.check_output(['node','-e',lesson_script],cwd=root))

with sync_playwright() as pw:
    engine = getattr(pw, os.getenv('KOTO_ENGINE','chromium'))
    browser = engine.launch(executable_path=os.getenv('KOTO_BINARY',engine.executable_path))
    page = browser.new_page(reduced_motion='reduce',locale='zh-CN')
    page.set_default_timeout(25000)
    errors, requests = [], []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('request', lambda r: requests.append(r.url))
    page.add_init_script("""
      window.clips=[];
      window.failed=false;
      addEventListener('speech-unavailable',()=>window.failed=true);
      if(window.speechSynthesis) speechSynthesis.speak=()=>window.failed=true;
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(...args){
        clips.push(this);
        return play.apply(this,args);
      };
      window.marks=[];
      new MutationObserver(()=>{
        const tile=document.querySelector('.tile-tray [data-now=true]');
        if (!tile) return;
        const n=Array.from(tile.parentElement.children).indexOf(tile);
        if (marks.at(-1)!==n) marks.push(n);
      }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-now']});
    """)
    advance = page.locator('.lesson-actions .primary-action')
    stack = page.locator('.puzzle-pieces')
    tray = page.locator('.tile-tray')
    hint = page.locator('.puzzle [role=status]')

    def button(name):
        return page.get_by_role('button',name=name,exact=True)

    def put(text):
        stack.get_by_role('button',name=text,exact=True).click()

    def fits():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),page.url

    for number,(answers,pieces,hints,stems) in enumerate(cases,1):
        width = [320,390,768,1280][number%4]
        page.set_viewport_size({'width':width,'height':760})
        page.goto(base+'#learn/'+str(number),wait_until='domcontentloaded')
        expect(page.locator('.lesson-kicker')).to_have_text('第 '+str(number)+' 课')
        advance.click()
        expect(page.locator('.word-study')).to_be_visible()
        advance.click()
        expect(page.locator('.model-layout')).to_be_visible()
        advance.click()
        for answer in answers:
            page.locator('.check-options button').filter(has_text=re.compile('^[ABC]'+re.escape(answer)+'$')).click()
            advance.click()
        expect(stack).to_be_visible()
        fits()
        button('给个提示').click()
        expect(hint).to_contain_text(hints[0])
        button('收起提示').click()
        if number in (1,11,38):
            button('听示范').click()
            page.wait_for_function('clips.length && clips.at(-1).currentTime>0')
            button('听示范').click()
            expect(tray.locator('[data-now=true]')).to_have_count(0)
        put(pieces[-1])
        tray.get_by_role('button',name=pieces[-1],exact=True).click()
        expect(tray.locator('button')).to_have_count(0)
        for text in pieces[:-2]+pieces[-2:][::-1]:
            put(text)
        expect(hint).to_contain_text(hints[-2])
        expect(stack).to_have_count(0)
        expect(advance).to_be_disabled()
        expect(tray.locator('[data-result=wrong]')).to_have_attribute('aria-label',pieces[-1])
        fits()
        page.locator('.order-retry').click()
        expect(tray.locator('button')).to_have_count(len(pieces)-2)
        expect(hint).to_contain_text(hints[-2])
        for text in pieces[-2:]:
            put(text)
        expect(hint).to_contain_text('顺序正确')
        expect(advance).to_be_enabled()
        fits()
        tray.locator('button').last.click()
        expect(hint).to_contain_text(hints[-1])
        page.evaluate('marks=[];clips=[]')
        button('慢速听').click()
        expect(button('慢速听')).to_have_attribute('aria-pressed','true')
        expect(button('慢速听')).to_have_attribute('aria-pressed','false',timeout=30000)
        clips = page.evaluate('clips.map(c=>[c.src,c.playbackRate,c.ended])')
        assert len(clips)==len(stems),(number,clips)
        for (url,rate,ended),stem in zip(clips,stems):
            assert stem in url and rate==.75 and ended,(number,url,stem,rate)
        assert page.evaluate('marks')==list(range(len(pieces))),(number,page.evaluate('marks'))
        assert not page.evaluate('failed')
        if number==11:
            button('听示范').click()
            page.wait_for_function('clips.length>3 && clips.at(-1).currentTime>0')
            advance.click()
            page.wait_for_timeout(900)
            assert page.evaluate('clips.length===4 && clips.every(c=>c.paused)')
        else:
            advance.click()
        expect(page.locator('.course-done')).to_be_visible()
        if number%5==0:
            print('OK',number,flush=True)
    assert not errors,errors
    assert not any('/reading-voice/' in path for path in requests)
    print(engine.name,'OK:',len(cases),'reorder exercises, hints, prefix repair, timed playback and exit')
    browser.close()
