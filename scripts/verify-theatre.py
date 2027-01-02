"""Play branching scenes with real media, then try the private rehearsal with a fake microphone."""
import json
import os
import re
import subprocess
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


base = os.getenv("KOTO_URL", "http://127.0.0.1:4173/")
engine = os.getenv("KOTO_ENGINE", "chromium")
clips = json.loads(Path('src/data/sceneSpeech.json').read_bytes())
episodes = json.loads(subprocess.check_output([
    'node', '--input-type=module', '-e',
    "import{episodes}from'./src/grove/theatre/episodes.ts';console.log(JSON.stringify(episodes))"
]))
everything = os.getenv('KOTO_COMPLETE') == '1'


def recording(line):
    return '/oral/' + clips[re.sub(r"\[.*?\]", "", line)] + '.flac'


def button(name):
    return page.get_by_role("button", name=name, exact=True)


def heard(*turns):
    expected = [recording(t[0]) if t else 'blob' for t in turns]
    page.wait_for_function("n=>sounded.length>=n",arg=len(expected))
    assert page.evaluate("sounded.map(t=>t[0])")==expected, (page.url, expected, page.evaluate("sounded"))


def clear():
    page.evaluate("sounded=[]")


def fits():
    widths = page.evaluate("[document.documentElement.scrollWidth, innerWidth]")
    assert widths[0]<=widths[1], (page.url,widths)


def entry(scene):
    return page.evaluate("k=>JSON.parse(localStorage.kotonoha_atelier_profile_v1).traces['scene-'+k]", scene)


with sync_playwright() as pw:
    driver = getattr(pw, engine)
    audio_test = engine == 'chromium'
    flags = ['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'] if audio_test else []
    browser = driver.launch(executable_path=os.getenv('KOTO_BINARY', driver.executable_path), args=flags)
    page = browser.new_page(viewport={'width':375,'height':810}, reduced_motion='reduce', locale='zh-CN')
    page.set_default_timeout(25000)
    errors = []
    page.on("pageerror", lambda e:errors.append(str(e)))
    page.on("request",lambda r:errors.append(r.url) if re.search(r'\.onnx|[/:](?:localhost|127.0.0.1):\d+/(?:tts|v1/)',r.url) or r.method not in ('GET','HEAD','OPTIONS') else None)
    page.on("response",lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
    page.add_init_script("""
      window.sounded=[];
      window.addEventListener('speech-unavailable',e=>sounded.push(['error',e.detail]));
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){
        this.addEventListener('playing',()=>{
          sounded.push([this.src.startsWith('blob:')?'blob':new URL(this.src).pathname,this.playbackRate,this.currentTime]);
        },{once:true});
        return play.call(this);
      };
    """)
    page.goto(base+'#scene',wait_until='domcontentloaded',timeout=60000)
    page.locator('.cinema-lead').wait_for()
    if os.getenv("KOTO_LETTERS"):
        clips.update(json.loads(Path('src/data/postSpeech.json').read_bytes()))
        proof = Path('src/data/echoesSpeech.json')
        if proof.exists():
            clips.update(json.loads(proof.read_bytes()))
        letters = json.loads(subprocess.check_output([
            'node', '--input-type=module', '-e',
            "import{letters}from'./src/grove/theatre/letters.ts';console.log(JSON.stringify(letters))"
        ]))
        page.locator('a[href="#scene/letters"]').first.click()
        cards=page.locator('.post-sorting li')
        expect(cards).to_have_count(len(letters))
        button('创作').click()
        expect(cards).to_have_count(sum(l["theme"]=='创作' for l in letters))
        button('全部').click()
        page.evaluate("""() => {
          const play=HTMLMediaElement.prototype.play;
          HTMLMediaElement.prototype.play=function(){
            this.addEventListener('playing',()=>{if(!this.src.startsWith("blob:")) this.playbackRate=4},{once:true});
            return play.call(this)
          }
        }""")
        total=0
        for n,l in enumerate(letters):
            key=l['id']
            if not everything and key not in ('maple','light'):
                continue
            print('letter',key,flush=True)
            page.set_viewport_size(dict(width=[320,375,720,900,1440,965][n%6],height=801))
            fits()
            page.locator('.post-sorting a[href="#scene/letters/'+key+'"]').click()
            page.locator('.post-fold').wait_for()
            assert not page.locator('.post-cue,.post-leaf,.post-replies').count()
            clear()
            button('听来信').click()
            heard(l['incoming'])
            button('原句与提示').click()
            expect(page.locator('.post-cue')).to_contain_text(l['hint'])
            first='追问一句？ '+key
            second='もう一度、聞かせて。 '+key
            page.locator('.post-first textarea').fill(first)
            page.locator('.post-fold').click()
            leaf=page.locator('.post-leaf')
            expect(leaf.locator('h2')).to_have_text(l['author'])
            assert leaf.locator('nav a').evaluate_all("links=>links.map(a=>a.getAttribute('href'))")==[v for _,v in l['sources']]
            quotes=[l] if 'exchange' not in l else [l['exchange'][0],l,l['exchange'][1]]
            for j,q in enumerate(quotes):
                if j:
                    leaf.locator('.post-follow').click()
                expect(leaf.locator('blockquote')).to_have_text(q['excerpt'].replace('　',''))
                expect(leaf).to_contain_text(q['gloss'])
                if proof.exists():
                    clear()
                    leaf.locator('.grove-sound').click()
                    heard([q['now']])
                fits()
            expect(leaf.locator('.post-margin')).to_have_text(l['reading'])
            for i,(style,word,echo,note) in enumerate(l['replies']):
                page.locator('.post-choices button').nth(i).click()
                expect(page.locator('.post-reason')).to_have_text(note)
                expect(page.locator('.post-choices button[aria-pressed=true]')).to_have_text(style)
                clear()
                button('听完整来回').click()
                heard(l['incoming'],word,echo)
                button('听完整来回').wait_for()
                if total==0 and audio_test:
                    button('换我说中间这句').click()
                    page.get_by_role('img',name='示范音量起伏').wait_for()
                    button('开始录音').click()
                    button('停止录音').wait_for()
                    page.wait_for_timeout(1150)
                    button('停止录音').click()
                    page.get_by_role('img',name='我的跟读音量起伏').wait_for()
                    clear()
                    button('把我放进对话').click()
                    heard(l['incoming'],None,echo)
                    button('把我放进对话').wait_for()
                    page.keyboard.press('Escape')
                    page.get_by_role('dialog').wait_for(state='detached')
                fits()
                total+=1
            assert entry('post-'+key)['seen']==7
            expect(page.locator('.post-edit p')).to_have_text(first)
            page.locator('.post-edit textarea').fill(second)
            button('暂时合上').click()
            page.locator('.post-fold').click()
            expect(page.locator('.post-edit textarea')).to_have_value(second)
            page.locator('.post-edit a[href="#scene/notes"]').click()
            note=page.locator('.playbook-note[href="#scene/letters/'+key+'"]')
            expect(note).to_contain_text(first)
            expect(note).to_contain_text(second)
            note.click()
            expect(page.locator('.post-first textarea')).to_have_value(first)
            expect(page.locator('.post-edit textarea')).to_have_value(second)
            page.locator('.post-reading header a[href="#scene/letters"]').click()
            expect(page.locator('.post-cover a')).to_have_attribute('href','#scene/letters/'+key)
        page.reload(wait_until='domcontentloaded')
        page.locator('.post-cover a').click()
        expect(page.locator('.post-first textarea')).to_have_value(first)
        expect(page.locator('.post-edit textarea')).to_have_value(second)
        assert not errors, errors[:10]
        print('OK',engine,total,'exchanges, annotated sources, two drafts, microphone',audio_test)
        browser.close()
        raise SystemExit
    if os.getenv("KOTO_SECOND"):
        clips.update(json.loads(Path('src/data/sequelSpeech.json').read_bytes()))
        sequels = json.loads(subprocess.check_output([
            'node', '--input-type=module', '-e',
            "import{sequels}from'./src/grove/theatre/sequels.ts';console.log(JSON.stringify(sequels))"
        ]))
        page.evaluate("""() => {
          const play=HTMLMediaElement.prototype.play;
          HTMLMediaElement.prototype.play=function(){
            this.addEventListener('playing',()=>{if(!this.src.startsWith("blob:")) this.playbackRate=8},{once:true});
            return play.call(this)
          }
        }""")
        total = 0
        for i,e in enumerate(episodes):
            key=e['id']
            if not everything and key not in ('moon','umbrella'):
                continue
            root='#scene/'+key
            for j,(you,other,effect) in enumerate(e['replies']):
                path=root+'/after/'+str(j+1)
                print(path,flush=True)
                width = [320,375,430,768,1050,1520][(i+j)%6]
                page.set_viewport_size(dict(width=width,height=780))
                page.evaluate("root=>location.hash=root",root)
                expect(page.locator('.cinema-frame h1')).to_have_text(e['title'])
                button('直接看原文').click()
                button(e['guess'][0]).click()
                page.locator('.responses>div button').nth(j).click()
                door=page.locator('.after-door')
                expect(door).to_have_attribute('href',path)
                door.click()
                page.locator('.second-act .cue-player').wait_for()
                assert not page.locator('.responses,.cue-copy').count()
                setting,terms,cue,why,*answers=sequels[key][j]
                expect(page.locator('.cinema-frame')).to_contain_text(setting)
                expect(page.locator('.earlier summary [lang]')).to_have_text(re.sub(r"\[.*?\]", "",you[0]))
                page.locator('.earlier summary').click()
                expect(page.locator('.earlier')).to_contain_text(other[1])
                if total==0:
                    clear()
                    button('连听上一幕').click()
                    heard(e['cue'],you,other)
                    button('连听上一幕').wait_for()
                fits()
                page.locator('.earlier summary').click()
                clear()
                page.locator('.cue-player').click()
                heard(cue)
                choices=page.locator('.responses>div button')
                choices.first.wait_for()
                expect(choices).to_have_count(2)
                assert not page.locator('.cue-copy').count()
                button('原句').click()
                expect(page.locator('.cue-copy')).to_contain_text(cue[1])
                for k,(mine,theirs,note) in enumerate(answers):
                    clear()
                    choices.nth(k).click()
                    expect(page.locator('.rejoinder aside p')).to_have_text(note)
                    expect(page.locator('.second-clue p')).to_be_visible()
                    expect(page.locator('.second-clue p')).to_have_text(why)
                    expect(page.locator('.other-roads a')).to_have_count(len(e['replies'])-1)
                    heard(mine,theirs)
                    if total==0 or (key=='moon' and j==2 and k==0):
                        clear()
                        button('两幕连听').click()
                        expect(page.locator('.rejoinder h2')).to_have_text('两幕连听 · 第一幕')
                        expect(page.locator('.rejoinder .scene-lines')).to_contain_text(you[1])
                        heard(e['cue'],you,other,cue,mine,theirs)
                        expect(page.locator('.rejoinder .scene-lines')).to_contain_text(mine[1])
                        button('两幕连听').wait_for()
                    if total==0 and audio_test:
                        button('录下我的回答').click()
                        page.get_by_role('img',name='示范音量起伏').wait_for()
                        button('开始录音').click()
                        button('停止录音').wait_for()
                        page.wait_for_timeout(1150)
                        button('停止录音').click()
                        page.get_by_role('img',name='我的跟读音量起伏').wait_for()
                        clear()
                        button('把我放进对话').click()
                        heard(cue,None,theirs)
                        button('把我放进对话').wait_for()
                        page.keyboard.press('Escape')
                        page.get_by_role('dialog').wait_for(state="detached")
                    fits()
                    total+=1
                page.wait_for_function("""k=>(JSON.parse(localStorage.kotonoha_atelier_profile_v1).traces[k]?.seen&24)===24""",
                                       arg='scene-after-'+key+'-'+str(j+1))
                if not j:
                    page.locator('.other-roads a').first.click()
                    expect(page.locator('.cinema-frame')).to_contain_text(sequels[key][1][0])
                assert not errors, errors[:10]
            page.evaluate("location.hash='#scene'")
            expect(page.get_by_role('link',name=re.compile('接着上次'))).to_have_attribute('href',path)
            count=len(e['replies'])*2
            expect(page.locator('.theatre-program a[href="'+root+'"]')).to_contain_text(f'{count}/{count} 种收尾')
        page.reload(wait_until='domcontentloaded')
        page.get_by_role('link',name=re.compile('接着上次')).click()
        page.locator('.earlier summary').wait_for()
        assert page.url.endswith(path) and not errors, (page.url,errors[:10])
        print('OK',total,'second-act endings, cross-act playback, microphone:',audio_test,'resume after reload')
        browser.close()
        raise SystemExit

    button('天文台').click()
    expect(page.locator('.cinema-lead a')).to_have_attribute("href","#scene/scope")
    button('鸭川边').click()
    page.locator('.cinema-lead a').click()
    page.locator('.cue-player').wait_for()
    moon = next(e for e in episodes if e['id']=='moon')
    assert not page.locator('.interpret,.responses').count()
    button('切换语速').click()
    page.locator('.cue-player').click()
    heard(moon['cue'])
    assert page.evaluate("sounded[0][1]")==.75
    page.locator('.interpret').wait_for()
    assert not page.locator('.cue-copy').count()
    clear()
    button('从半句处听').focus()
    page.keyboard.press('Enter')
    heard(moon['cue'])
    assert page.evaluate("sounded[0][2]") > .34
    button(moon['guess'][1]).click()
    expect(page.locator(".cue-hint")).to_contain_text('不能断定')
    button('切换语速').click()
    clear()
    page.locator('.responses>div button').first.click()
    page.locator('.scene-lines').wait_for()
    heard(*moon['replies'][0][:2])
    clear()
    button('连听对话').click()
    heard(moon['cue'], *moon['replies'][0][:2])
    button('连听对话').wait_for()
    if audio_test:
        button('录下我的回答').click()
        page.get_by_role('img',name='示范音量起伏').wait_for()
        button('开始录音').click()
        button('停止录音').wait_for()
        page.wait_for_timeout(1050)
        button('停止录音').click()
        page.get_by_role('img',name='我的跟读音量起伏').wait_for()
        clear()
        button('把我放进对话').click()
        heard(moon['cue'],None,moon['replies'][0][1])
        button('把我放进对话').wait_for()
        page.keyboard.press('Escape')
        page.get_by_role('dialog').wait_for(state="detached")
    button('重听开场').click()
    assert not page.locator('.responses,.interpret,.playbook').count()
    print('OK cold listen, slow cue seek, 3-line replay, microphone:',audio_test,flush=True)

    tested=0
    for i,e in enumerate(episodes):
        key=e['id']
        if not everything and key not in ('umbrella','saturday','credit','seeoff','moon','scope','letter','waka','cloud','glass'):
            continue
        print(key, flush=True)
        width = [320,375,430,768,1050,1520][i%6]
        page.set_viewport_size(dict(width=width,height=780))
        page.evaluate("id=>location.hash='#scene/'+id",key)
        expect(page.locator('.cinema-frame h1')).to_have_text(e['title'])
        fits()
        assert not page.locator('.interpret').count()
        if everything or key in ('scope','seeoff'):
            clear()
            page.locator('.cue-player').click()
            heard(e['cue'])
        else:
            button('原句').click()
        button(e['guess'][0]).click()
        expect(page.locator('.cue-hint')).to_contain_text(e['guess'][2])
        choices=page.locator('.responses>div button')
        expect(choices).to_have_count(len(e['replies']))
        for j,(you,other,effect) in enumerate(e['replies']):
            clear()
            choices.nth(j).click()
            expect(page.locator('.rejoinder aside p')).to_have_text(effect)
            expect(page.locator('.scene-lines li')).to_have_count(3)
            if everything:
                heard(you,other)
            tested+=1
            fits()
        flags=4|sum(8<<j for j in range(len(e['replies'])))
        page.wait_for_function("([id,m])=>(JSON.parse(localStorage.kotonoha_atelier_profile_v1).traces['scene-'+id]?.seen&m)===m",arg=[key,flags])
        assert entry(key)['answer']==1
        if e['act']==5 or key in ('screen','sleeve','letter','gate'):
            a=page.locator('.margin-study [aria-live]')
            before=a.inner_text()
            page.locator('.margin-study button').last.click()
            assert a.inner_text()!=before
        if key in ('waka','cloud'):
            sample='みおくりの/ふねのきてきが/とおざかる/まだふるてには/あさのひかりが' if key=='waka' else 'なつのくも/こをかたにのせ/てをふった'
            field=page.locator('#my-phrasing')
            field.fill(sample)
            result=page.locator('.measure').inner_text()
            assert re.findall(r'([57]) / \1 拍',result)==list('57577' if key=='waka' else '575'),result
            if key=='waka':
                field.fill('まだふるてには\nあさのひかりが')
                assert page.locator('.measure').inner_text().count('7 / 7')==2
        if key=='glass':
            page.locator('#my-phrasing').fill('雨がやんでも、傘がまだ二本。')
        fits()
    page.locator('.margin-pen a').click()
    page.locator(".playbook-notes").wait_for()
    test='雨がやんでも、傘がまだ二本。'
    page.locator('.playbook-note',has_text=test).click()
    expect(page.locator('#my-phrasing')).to_have_value(test)
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('#my-phrasing')).to_have_value(test)
    button('重听开场').click()
    assert not page.locator('.playbook').count()
    assert not errors, errors[:10]
    print("OK",tested,"branches, saved drafts, metre, narrow mobile layout and re-entry")
    browser.close()
