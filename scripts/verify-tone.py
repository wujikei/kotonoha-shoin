"""Check distinct takes, re-listening, context swaps and returning to a blind comparison."""
import json
import os
import re
import subprocess
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base = os.getenv("KOTO_URL","http://127.0.0.1:4173/")
tones = json.loads(subprocess.check_output([
    'node','--input-type=module','-e',
    "import{tones}from'./src/grove/theatre/tones.ts';console.log(JSON.stringify(tones))"
]))
clips = json.loads(Path('src/data/toneSpeech.json').read_bytes())
takes = json.loads(Path('src/data/inflection.json').read_bytes())


def recorded(line):
    return '/oral/'+clips[re.sub(r'\[.*?\]', '', line[0])]+'.flac'


def button(name):
    return page.get_by_role('button',name=name,exact=True)


def choose(name):
    button(name).click()


def played(count):
    page.wait_for_function("n=>heard.length>=n",arg=count)
    segments=page.evaluate('heard.splice(0)')
    assert len(segments)==count,segments
    return segments


def fits():
    assert page.evaluate("""()=>
      document.documentElement.scrollWidth<=innerWidth+1 &&
      ![...document.querySelectorAll('.tone-source,.tone-take,.tone-contexts section')].some(
        el=>el.scrollWidth>el.clientWidth+1)
    """),(page.url,page.viewport_size)


with sync_playwright() as pw:
    driver=getattr(pw,os.getenv('KOTO_ENGINE','chromium'))
    browser=driver.launch(executable_path=os.getenv('KOTO_BINARY',driver.executable_path))
    page=browser.new_page(locale='zh-CN',reduced_motion='reduce')
    page.set_default_timeout(28000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
    page.on('request',lambda r:errors.append(r.url) if r.method not in ('GET','HEAD','OPTIONS') else None)
    page.add_init_script("""
      const play=HTMLMediaElement.prototype.play;
      window.heard=[];
      HTMLMediaElement.prototype.play=function(){
        this.addEventListener('playing',()=>{
          heard.push([new URL(this.src).pathname,this.currentTime,this.playbackRate]);
          this.playbackRate=4;
        },{once:true})
        return play.call(this)
      };
    """)
    page.goto(base+'#scene',wait_until='domcontentloaded',timeout=60000)
    page.locator('a[href="#scene/tone"]').click()
    page.locator('.tone-take').first.wait_for()
    total=0
    for i,t in enumerate(tones):
        uid=t['id']
        if not os.getenv('KOTO_COMPLETE') and uid not in ('fine','work','yes'):continue
        print('same line',uid,flush=True)
        page.set_viewport_size(dict(width=[320,390,760,1000,1480][i%5],height=804))
        target='#scene/tone/'+uid
        if i:
            if page.locator('.tone-select').is_visible():
                page.locator('.tone-select select').select_option(uid)
            else:
                page.locator('.tone-room nav a[href="'+target+'"]').click()
        expect(page.locator('.tone-lab header p').first).to_have_text(t['prompt'])
        assert not page.locator('.tone-line,.tone-contexts').count()
        fits()
        choose('原速 · 1.0×')
        labels=[]
        for s in 'AB':
            choose('听 '+s)
            src,_,rate=played(1)[0]
            assert abs(rate-.74)<.005
            button('听 '+s).wait_for()
            labels.append(src)
            if s=='A':
                assert not button('选 A').count()
        tracks=['/inflection/'+p['id']+'.flac' for p in takes[uid]]
        assert set(labels)==set(tracks),(uid,labels,tracks)
        choose('慢放 · 0.74×')
        choose('选 A')
        lines=page.locator('.tone-line path')
        expect(lines).to_have_count(2)
        assert lines.evaluate_all('ls=>ls.every(s=>s.getTotalLength()>0)')
        choose('回听 A 的尾音')
        last=played(1)[0]
        assert last[0]==labels[0] and last[1]>=max(0,takes[uid][tracks.index(labels[0])]['ms']/1000-.64)
        expect(page.locator('.tone-contexts h2')).to_have_text(t['title'])
        fits()
        for swap in [False,True]:
            if swap:
                choose('把两遍对调')
            for j,(place,start,end,note) in enumerate(t['places']):
                box=page.locator('.tone-contexts section').nth(j)
                expect(box.locator('h3')).to_have_text(place)
                expect(box.locator('p').last).to_have_text(note)
                player=box.locator('.tone-trio')
                take=tracks[j^int(swap)]
                expect(player).to_contain_text('AB'[labels.index(take)])
                player.click()
                got=[s[0] for s in played(3)]
                assert got==[recorded(start),take,recorded(end)],(uid,got)
                expect(player).to_contain_text('连听三句',timeout=15000)
                total+=1
        bits=page.evaluate("s=>JSON.parse(localStorage.kotonoha_atelier_profile_v1).traces['scene-tone-'+s].seen",uid)
        assert bits==7,bits
        choose('重新盲听')
        expect(button('选 A')).to_have_count(0)
        expect(lines).to_have_count(0)
        choose('直接看对照')
        expect(lines).to_have_count(2)
    assert not errors,errors[:8]
    print('OK',driver.name,total,'spoken conversations, blind A/B, measured tails and swapped takes')
    browser.close()
