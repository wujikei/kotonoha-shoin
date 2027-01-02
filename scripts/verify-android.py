"""Check the test build on a running Android emulator. Does not require a microphone."""
import argparse
import itertools
import json
import re
import statistics
import subprocess
import time
from pathlib import Path
from urllib.request import urlopen
from websockets.sync.client import connect

serial = argparse.ArgumentParser()
serial.add_argument('emulator', help='adb serial, e.g. emulator-5556')
serial.add_argument('--cross-city', action='store_true', help='Measure a two-lap atlas flight instead of the lesson checks')
args = serial.parse_args()
target = args.emulator
if not target.startswith('emulator-'):
    raise SystemExit('Use a test emulator for these reading and lesson checks.')


def adb(*args):
    return subprocess.check_output(['adb', '-s', target, *args], encoding='utf-8').strip()


def js(source):
    n = next(counter)
    page.send(json.dumps(dict(id=n, method='Runtime.evaluate', params={
        'expression':source, 'awaitPromise':True, 'returnByValue':True, 'userGesture':True,
    })))
    while True:
        msg = json.loads(page.recv(timeout=30))
        if msg.get('id') != n:
            continue
        result = msg['result']
        if 'exceptionDetails' in result:
            raise AssertionError(result['exceptionDetails'])
        return result['result'].get('value')


def wait(expr):
    start = time.monotonic()
    while time.monotonic() < start + 35:
        if js(expr):
            return
        time.sleep(.25)
    raise TimeoutError(expr)


def visit(route, expr):
    js('location.hash=' + json.dumps(route))
    wait(expr)
    assert js('document.documentElement.scrollWidth <= innerWidth+1'), route
    print(route, 'OK', flush=True)


def press(label):
    item = "[...document.querySelectorAll('button')].find(b=>b.innerText.includes(%s)||b.ariaLabel?.includes(%s))" % (
        json.dumps(label), json.dumps(label))
    wait('!!' + item)
    js(item + '.click()')


def listen_pair(selector):
    assert js("""(async()=>{
        const play=HTMLMediaElement.prototype.play;
        const ended=[];
        try {
            return await new Promise(resolve=>{
                HTMLMediaElement.prototype.play=function(...args){
                    this.addEventListener('ended',()=>{
                        ended.push(this.currentSrc);
                        if(ended.length===2)resolve(ended.every(url=>url.endsWith('.flac'))&&ended[0]!==ended[1]);
                    },{once:true});
                    return play.apply(this,args);
                };
                document.querySelector(SELECTOR).click();
                setTimeout(()=>resolve(false),13500);
            });
        } finally { HTMLMediaElement.prototype.play=play; }
    })()""".replace('SELECTOR', json.dumps(selector)))


def grove_checks():
    def trial(route, selector, blob=False):
        if route:
            visit(route, f"!!document.querySelector({json.dumps(selector)})")
        src = js("""(async()=>{
            const play=HTMLMediaElement.prototype.play;
            try {
                return await new Promise(resolve=>{
                    HTMLMediaElement.prototype.play=function(...args){
                        this.addEventListener('playing',()=>resolve(this.currentSrc),{once:true});
                        return play.apply(this,args);
                    };
                    document.querySelector(SELECTOR).click();
                    setTimeout(()=>resolve(''),15000);
                });
            } finally { HTMLMediaElement.prototype.play=play; }
        })()""".replace('SELECTOR',json.dumps(selector)))
        if blob:
            assert src.startswith('blob:https://appassets.androidplatform.net/'), src
        else:
            assert src.startswith('https://appassets.androidplatform.net/') and src.endswith('.flac'), (route,src)
        return src

    visit('#tree/月', "document.querySelector('.seed-orb')?.innerText.includes('月')")
    js("document.querySelector('.seed-orb').click()")
    wait("document.querySelectorAll('.twig').length>=5 && document.querySelector('.twig-title h2')?.textContent==='月'")
    if js("document.querySelector('.handle-note').offsetWidth>0"): press('例句与释义')
    wait("!!document.querySelector('.twig-quote')")
    wait("!!document.querySelector('.tree-ways summary')")
    js("document.querySelector('.tree-ways summary').click()")
    wait("document.querySelector('.ways-gloss')?.textContent==='地球の天然衛星'")
    js("document.querySelector('[aria-label=下一义项]').click()")
    wait("!!document.querySelector('[aria-label^=\"连接「月光」\"]')")
    js("document.querySelector('[aria-label^=\"连接「月光」\"]').click()")
    wait("document.querySelector('.twig-title h2')?.textContent==='月光'")
    if js("document.querySelector('.handle-note').offsetWidth>0"): press('例句与释义')
    wait("document.querySelector('.ways-gloss')?.textContent==='月の光'")
    visit('#home', "!!document.querySelector('.cover-choices')")
    js("document.querySelector('.cover-choices button:nth-child(2)').click()")
    wait("!!document.querySelector('.cover-levels button')")
    js("document.querySelector('.cover-levels button:last-child').click()")
    wait("document.querySelector('.feature-buttons .primary-action')?.hash.startsWith('#path/N1/')")
    visit('#path/N1/unit/trace', "!!document.querySelector('.syllabus-compact select')")
    wait("!!document.querySelector('a[href=\"#path/N1/doorbell\"]')")
    ma = json.loads((Path(__file__).resolve().parents[1] / 'src/data/speech.json').read_bytes())['ま']
    assert trial('#path/N1/doorbell','button[aria-label="听读 間"]').endswith('/voices/'+ma+'.flac')
    wait("!!document.querySelector('a[aria-label=在词树里展开間]')")
    js("document.querySelector('a[aria-label=在词树里展开間]').click()")
    wait("!!document.querySelector('.seed-orb[aria-busy=false]')")
    js("document.querySelector('.seed-orb').click()")
    wait("document.querySelectorAll('.twig').length>=5 && document.querySelector('.twig-title h2')?.textContent==='間'")
    if js("document.querySelector('.handle-note').offsetWidth>0"): press('例句与释义')
    wait("document.querySelectorAll('.study-slip ruby:has(mark) rt')[1]?.textContent==='ま'")
    assert '/oral/' in trial(None,'.study-slip .grove-sound')
    js("document.querySelector('.ear-open').click()")
    wait("!!document.querySelector('.branch-ear footer .grove-link')")
    js("document.querySelector('.branch-ear footer .grove-link').click()")
    wait("document.querySelectorAll('.branch-ear [aria-label=听过]').length>=2")
    trial(None,'.branch-ear footer .primary-action')
    wait("!!document.querySelector('.ear-options button:not(:disabled)')")
    js("document.querySelector('.ear-options button:not(:disabled)').click()")
    wait("!!document.querySelector('.branch-ear .ear-role')")
    js("document.querySelector('.grove-dialog [aria-label=关闭]').click()")
    wait("!document.querySelector('.branch-ear')")
    print('Offline branch quiz OK', flush=True)
    check = [
        ('#path/N1/words/parting','.word-sound button[aria-label="听例句"]'),
        ('#jlpt/practice-cold','.exam-lesson .grove-sound'),
        ('#path/N1/futon','.duet-leaf .grove-sound'),
        ('#path/N1/soundgap','.duet-leaf .grove-sound'),
        ('#scene/moon','.cue-player'),
    ]
    for route, selector in check:
        assert '/oral/' in trial(route,selector)
    wait("!!document.querySelector('.interpret')")
    assert '/oral/' in trial('#scene/moon/after/3','.second-act .cue-player')
    wait("document.querySelectorAll('.second-act .responses>div button').length===2")
    js("document.querySelector('.second-act .responses>div button').click()")
    wait("document.querySelector('.rejoinder aside')?.textContent.includes('需要时间')")
    press('两幕连听')
    wait("document.querySelector('.rejoinder h2')?.textContent.includes('第一幕')")
    wait("document.querySelector('.rejoinder h2')?.textContent.includes('第二幕')")
    wait("document.querySelector('.rejoinder h2')?.textContent==='刚才的对话'")
    sample=trial('#scene/facets/mizu','.facet-term .grove-sound')
    assert '/oral/' in sample
    js("document.querySelector('.facet-tools .primary-action').click()")
    assert '/oral/' in trial('#scene/facets/mizu','.facet-quiz .grove-sound')
    wait("document.querySelectorAll('.facet-choices button').length===3")
    js("document.querySelector('.facet-choices button').click()")
    wait("!!document.querySelector('.facet-review')")
    assert '/oral/' in trial('#scene/letters/maple','.post-first .grove-sound')
    js("document.querySelector('.post-fold')?.click()")
    wait("!!document.querySelector('.post-leaf .grove-sound')")
    assert '/oral/' in trial(None,'.post-leaf .grove-sound')
    js("document.querySelectorAll('.post-choices button')[1].click()")
    wait("document.querySelectorAll('.post-choices button')[1].getAttribute('aria-pressed')==='true'")
    assert '/oral/' in trial(None,'.post-dialogue>div:nth-child(2) .grove-sound')
    a = trial('#scene/tone/fine','.tone-lane:first-child .tone-take')
    wait("!!document.querySelector('.tone-lane:first-child [aria-label=已听]')")
    b = trial(None,'.tone-lane:nth-child(2) .tone-take')
    assert a!=b and all('/inflection/' in src for src in [a,b])
    press('直接看对照')
    wait("document.querySelectorAll('.tone-line path').length===2")
    compare = '.tone-contexts section:first-child li:nth-child(2) .grove-sound'
    first = trial(None,compare)
    press('把两遍对调')
    assert {first,trial(None,compare)}=={a,b}
    assert '/oral/' in trial(None,'.tone-contexts section:first-child li .grove-sound')
    installed = js("shoinEdition.packs.filter(v=>v.ready).map(v=>v.key)")
    visit('#tree/景気変動', "document.querySelector('.seed-orb[aria-busy=false]')?.innerText.includes('景気変動')")
    js("document.querySelector('.seed-orb').click()")
    wait("document.querySelector('.twig-title h2')?.textContent==='景気変動'")
    assert '/pronunciation/' in trial(None, '.twig-title .grove-sound')
    if 'dict-x' in installed:
        visit('#tree/天真爛漫', "document.querySelector('.seed-orb[aria-busy=false]')?.innerText.includes('天真爛漫')")
        js("document.querySelector('.seed-orb').click()")
        wait("document.querySelector('.twig-title h2')?.textContent==='天真爛漫'")
        if js("document.querySelector('.handle-note').offsetWidth>0"): press('例句与释义')
        wait("!!document.querySelector('.book-slip summary')")
        js("document.querySelector('.book-slip summary').click()")
        wait("!!document.querySelector('.slip-phrase .grove-sound')")
        trial(None,'.slip-phrase .grove-sound', blob=True)
    for group, word in zip('nrmatksh','日本風 隣人愛 免税店 隠遁者 跳躍力 紙袋 神秘性 副産物'.split(),strict=True):
        if 'dict-'+group not in installed:
            continue
        visit('#tree/'+word, f"document.querySelector('.seed-orb[aria-busy=false]')?.innerText.includes('{word}')")
        js("document.querySelector('.seed-orb').click()")
        wait(f"document.querySelector('.twig-title h2')?.textContent==='{word}'")
        trial(None, '.twig-title .grove-sound', blob=True)
    print('Offline dictionary OK',[v for v in installed if v.startswith('dict-')],flush=True)
    titles = json.loads(Path('src/data/recitals.json').read_bytes())
    books = [key for key,item in titles.items() if key in ('gon','momotaro') or 'tales-'+item['volume'] in installed]
    for book in books:
        assert '/recitals/' in trial('#reading/book/'+book+'/1','.recital-start button')
        wait("!!document.querySelector('.reading-phrase')")
    print('Offline tree, sketch, exam, paired reading, theatre, idioms and',len(books),'books OK',flush=True)


def cross_city():
    results = []
    for _ in range(2):
        visit('#atlas/voice', "document.querySelector('.voice-feature') && document.querySelector('.field-photo img')?.naturalWidth>0")
        time.sleep(1)
        for city in ('01100','01203','26100','13113','13104','27100','47211','13104','01100'):
            result = js("""(async id=>{
              const start=performance.now(), elapsed=()=>Math.round(performance.now()-start);
              const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
              location.hash='#atlas/voice/'+id;
              const article=()=>document.querySelector('.voice-open[data-city="'+id+'"]');
              while(!article()&&elapsed()<10000)await frame();
              const text=elapsed();
              while(!article().querySelector('.photo-mount img')&&elapsed()<17000)await frame();
              const image=article().querySelector('.photo-mount img');
              const mount=elapsed();
              await image.decode();
              await frame();
              return {text, mount, ready:elapsed(), path:new URL(image.currentSrc).pathname};
            })(%s)""" % json.dumps(city))
            assert result['path'].startswith(('/atlas/photo/', '/atlas/fronts/')), result
            print(city, result, flush=True)
            results.append(result)
            time.sleep(.8)
    for key in ('text','mount','ready'):
        times = [r[key] for r in results]
        print(key, 'median', statistics.median(times), 'max', max(times), 'ms')


def checks():
    wait("window.shoinEdition?.packs.some(p=>p.key==='field')")
    streets = js("fetch('/atlas/streets/index.json').then(r=>r.json())")
    expanded = js("shoinEdition.packs.find(p=>p.key==='streets').ready")
    assert expanded == ('radius' not in streets)
    if not expanded:
        assert streets['radius'] > 0
    center = max(streets['tiers'][3], key=streets['tiers'][3].get)
    for url in ('/books/abe.json','/atlas/streets/0/221404.dat', f'/atlas/streets/3/{center}.dat'):
        assert js("""(async()=>{
          const url=%s;
          const full=new Uint8Array(await (await fetch(url)).arrayBuffer());
          const response=await fetch(url,{headers:{'X-Shoin-Range':'bytes=400-408'}});
          const data=new Uint8Array(await response.arrayBuffer());
          return response.status===206 && data.length===9 && data.every((b,i)=>b===full[400+i]);
        })()""" % json.dumps(url)), url
    speech = json.loads((Path(__file__).resolve().parents[1] / 'src/data/speech.json').read_bytes())
    assert js("""new Promise(resolve=>{
        const a=new Audio('/voices/%s.flac');
        a.onended=()=>resolve(a.duration>.5);a.onerror=()=>resolve(false);a.play();
        setTimeout(()=>resolve(false),8000);
    })""" % speech['ねこのて'])
    print('Byte ranges and lossless audio OK', flush=True)
    visit('#learn/1', "!!document.querySelector('.lesson-stage')")
    if js("!!document.querySelector('.course-done')"):
        press('重温本课')
    if js("!!document.querySelector('.lesson-actions .text-link')"):
        js("document.querySelector('.lesson-desk header li button').click()")
        wait("!document.querySelector('.lesson-actions .text-link')")
    press('写一遍')
    wait("!!document.querySelector('.ink-room[open] .brush-start')")
    press('默写')
    wait("!document.querySelector('.brush-start') && !!document.querySelector('.ink-room .ink-tools .text-link')")
    adb('shell','input','keyevent','4')
    wait("!document.querySelector('dialog')")
    press('下一步')
    wait("document.querySelectorAll('.word-list li').length === 4")
    press('遮住词义')
    wait("document.querySelectorAll('.show-gloss').length === 4")
    press('下一步')
    press('录下自己的读法')
    wait("document.querySelector('dialog')?.innerText.includes('开始录音')")
    assert js("document.querySelectorAll('dialog .sound-measure rect').length === 100")
    adb('shell','input','keyevent','4')
    wait("!document.querySelector('dialog')")
    visit('#kana/pairs/シツ', "document.querySelectorAll('.pair-voice').length===2")
    press('同步笔顺')
    wait("document.querySelector('.pair-control input').valueAsNumber < 980")
    press('毛笔')
    wait("document.querySelector('.type-specimen span')?.dataset.font==='brush'")
    press('听词补字')
    wait("!!document.querySelector('.fill-word')")
    for n in range(2):
        wait(f"document.querySelector('.pair-paper .shot-label span:last-child').innerText.startsWith('{n+1}')")
        gap = js("document.querySelector('.fill-word').textContent")
        pick = 'ツ' if 'バケ' in gap else 'シ'
        js(f"[...document.querySelectorAll('.pair-options button')].find(el=>el.textContent==='{pick}').click()")
        wait("!!document.querySelector('.pair-finish button')")
        if not n:
            press('听下一个词')
    press('比较下一组')
    wait("JSON.parse(localStorage.kotonoha_atelier_profile_v1).contrastSets.includes('シツ')")
    visit('#learn/19', "document.querySelector('.lesson-kicker')?.innerText.includes('19')")
    if js("!!document.querySelector('.course-done')"):
        press('重温本课')
    js("document.querySelector('.lesson-desk header li button').click()")
    wait("!document.querySelector('.lesson-actions .text-link')")
    press('下一步')
    wait("!!document.querySelector('.word-list')")
    press('下一步')
    wait("document.querySelectorAll('.hear-parts button').length === 3")
    wait("document.querySelector('.model-sheet img')?.naturalWidth > 0")
    assert js("""(async()=>{
        const play=HTMLMediaElement.prototype.play;
        try {
           return await new Promise(resolve=>{
             HTMLMediaElement.prototype.play=function(...args){
               this.addEventListener('ended',()=>resolve(this.currentSrc.endsWith('.flac')),{once:true});
               return play.apply(this,args);
             };
             document.querySelectorAll('.hear-parts button')[1].click();
             setTimeout(()=>resolve(false),8000);
           });
        } finally { HTMLMediaElement.prototype.play=play; }
    })()""")
    visit('#atlas/day/1231', "!!document.querySelector('.day-date') && !!document.querySelector('.day-question')")
    listen_pair('.day-date')
    press('慢听')
    wait("!document.querySelector('.day-answers button').disabled")
    press('屋外')
    wait("document.querySelector('.day-feedback').innerText.includes('答对了')")
    js("document.querySelector('.day-feedback a').click()")
    wait("document.querySelector('.day-where b')?.textContent==='銚子市'")
    visit('#atlas/voice/01100', "document.querySelector('.voice-open .field-photo img')?.naturalWidth>0")
    listen_pair('.voice-stage .voice-tools button:last-child')
    wait("document.querySelector('.voice-parts button:nth-child(2)')?.ariaPressed==='true'")
    press('听后拼句' if js("document.querySelector('.voice-begin').innerText.includes('听后拼句')") else '再拼一次')
    wait("document.querySelectorAll('.voice-pieces button').length===3")
    for part in ('雪像を','見に','行きませんか'):
        press(part)
    wait("!!document.querySelector('.voice-win')")
    assert js("JSON.parse(localStorage.kotonoha_atelier_profile_v1).atlasVoices.includes('01100:1')")
    grove_checks()
    visit('#reading/listen', "document.querySelectorAll('.listening-shelf article').length===2")
    press('试听 · やまなし')
    wait("!!document.querySelector('.listening-caption [aria-pressed=true]')")
    visit('#reading/along/yamanashi/94', "document.querySelector('.lantern-line[aria-current]')?.innerText.includes('やまなし')")
    press('播放伴读')
    wait("document.querySelector('.lantern audio')?.currentTime>.15")
    assert js("document.querySelector('.lantern audio').currentSrc.endsWith('.flac')")
    press('对读')
    wait("document.querySelectorAll('.story-pairs mark').length===2")
    press('爸爸开口')
    press('连听两句')
    wait("!!document.querySelector('.diptych-spread section:first-child.sounding')")
    wait("!!document.querySelector('.diptych-spread section:last-child.sounding')")
    press('看译文与解读')
    wait("!!document.querySelector('.diptych-answer')")
    adb('shell','input','keyevent','4')
    wait("!document.querySelector('dialog')")
    assert js("document.querySelector('.lantern audio').paused && location.hash.endsWith('/yamanashi/94')")
    visit('#reading/book/jiguchi/6', "document.querySelector('.ji-frame img')?.naturalWidth===6048")
    js("document.querySelectorAll('.ji-locator>div button')[1].click()")
    wait("document.querySelector('.ji-letters')?.textContent==='鬼に花棒'")
    js("document.querySelectorAll('.ji-letters button')[2].click()")
    wait("document.querySelector('.ji-detail b')?.textContent==='花'")
    press('认一字')
    wait("document.querySelectorAll('dialog .ji-letters button').length===3")
    adb('shell','input','keyevent','4')
    wait("!document.querySelector('dialog')")
    press('听谐音典故')
    wait("document.querySelectorAll('.ji-hear button').length===2")
    assert js("""(async()=>{
        const play=HTMLMediaElement.prototype.play;
        try {
            return await new Promise(resolve=>{
                HTMLMediaElement.prototype.play=function(...args){
                    this.addEventListener('ended',()=>resolve(this.currentSrc.endsWith('.flac')),{once:true});
                    return play.apply(this,args);
                };
                document.querySelector('.ji-hear button').click();
                setTimeout(()=>resolve(false),12000);
            });
        } finally { HTMLMediaElement.prototype.play=play; }
    })()""")
    press('原幅')
    wait("document.querySelector('.scan-stage img')?.naturalWidth===6048")
    visit('#reading/book/sangoku/1900',"document.querySelector('.original-lines')?.innerText.includes('司馬懿')")
    visit('#reading/book/yoake',"document.body.innerText.includes('夜明け前') && !!document.querySelector('.original-lines')")
    press('目录与跳页')
    press('最后一页')
    wait("document.querySelector('.original-lines')?.innerText.includes('第二部――終')")
    visit('#atlas/road/R001/46',"""document.body.innerText.includes('庄野') &&
        [...document.images].some(i=>i.src.includes('/prints/')&&i.naturalWidth>=4000)""")
    visit('#atlas/13104', "document.body.innerText.includes('新宿区')")
    wait("document.querySelector('.street-shortcut')?.disabled === false")
    press('到街上')
    wait("document.body.innerText.includes('看全城')")
    if not expanded:
        wait("!!document.querySelector('.street-expand')")
    if js("innerHeight > innerWidth && !!document.querySelector('[role=separator]')?.offsetWidth"):
        x, y, dy, ratio = js("""(()=>{
            const grip=document.querySelector('[role=separator]');
            const r=grip.getBoundingClientRect(), d=devicePixelRatio;
            return [Math.round((r.left+r.width/2)*d),Math.round((r.top+r.height/2)*d),
                    Math.round(55*d),grip.ariaValueNow];
        })()""")
        for _ in range(3):
            if 'shoin-ui.xml' in adb('shell','uiautomator','dump','/sdcard/shoin-ui.xml'):
                break
            time.sleep(1)
        else:
            raise AssertionError('Android UI is busy; no touch coordinates available.')
        ui = adb('shell','cat','/sdcard/shoin-ui.xml')
        adb('shell','rm','/sdcard/shoin-ui.xml')
        bounds = re.search(r'class="android.webkit.WebView"[^>]*bounds="\[(\d+),(\d+)\]', ui)
        assert bounds, 'Bring the test app to the foreground for the touch test.'
        x += int(bounds[1])
        y += int(bounds[2])
        adb('shell','input','swipe',str(x),str(y),str(x),str(y-dy),'520')
        wait("Number(document.querySelector('[role=separator]').ariaValueNow)<" + ratio)
        print('Touch resizing OK',flush=True)
    visit('#atlas/47211', "document.querySelector('.town-heading h1')?.innerText==='沖縄市'")
    wait("document.querySelector('.town-body>.field-photo img')?.naturalWidth===3338")
    assert js("""(()=>{
        const im=document.querySelector('.town-body>.field-photo img');
        return Math.abs(im.clientWidth/im.clientHeight-im.naturalWidth/im.naturalHeight)<.01;
    })()""")
    visit('#atlas/46218', "document.querySelector('.town-heading h1')?.innerText==='霧島市'")
    wait("document.querySelector('.town-body>.field-photo img')?.currentSrc.endsWith('/photo/240.jpg')")
    wait("document.querySelector('.town-body>.field-photo img')?.naturalWidth>0")
    visit('#atlas/41401', "document.querySelector('.town-heading h1')?.innerText==='有田町'")
    if js("shoinEdition.packs.some(v=>v.ready&&['field','south'].includes(v.key))"):
        wait("document.querySelector('.town-body>.field-photo img')?.naturalWidth>0")
        assert js("document.querySelector('.town-body>.field-photo img').currentSrc.endsWith('/album/12224556.jpg')")
    else:
        wait("document.querySelector('.town-body>.field-photo .missing-plate')?.innerText.includes('风土选集')")
    for n, key in [(10,None),(11,'bunsho-language'),(19,'bunsho-language'),(20,'bunsho-style'),
                   (49,'bunsho-style'),(50,'bunsho-writing'),(66,'bunsho-writing'),(67,'bunsho')]:
        local = not key or js(f"shoinEdition.packs.some(v=>v.key==='{key}'&&v.ready)")
        visit(f'#reading/book/bunsho/{n}', f"document.querySelector('.scan-stage img')?.src.endsWith('/facsimile/bunsho/{n:03}.jpg')")
        if local:
            wait("document.querySelector('.scan-stage img').naturalWidth===5188")
            assert js("document.querySelector('.scan-stage img').src.startsWith(location.origin+'/')")
        else:
            assert js("document.querySelector('.scan-stage img').src.startsWith('https://raw.githubusercontent.com/')")
            wait(f"document.querySelector('.ocr-note a')?.innerText.includes(shoinEdition.packs.find(v=>v.key==='{key}').title)")
    visit('#vault/settings',"document.querySelectorAll('.pocket-shelf li').length===shoinEdition.packs.length")
    assert js("""[...document.querySelectorAll('.pocket-shelf details')].every(d=>{
        d.open=true;
        return [...d.querySelectorAll('li')].every(li=>li.scrollWidth<=li.clientWidth+1);
    })""")


counter = itertools.count(1)
pid = adb('shell','pidof','jp.kotonoha.shoin.dev')
if not pid.isdigit():
    raise SystemExit('Open the debug build first.')
port = adb('forward','tcp:0','localabstract:webview_devtools_remote_' + pid)
try:
    with urlopen('http://127.0.0.1:' + port + '/json/list', timeout=25) as data:
        info = next(p for p in json.load(data) if p['type']=='page')
    assert info['url'].startswith('https://appassets.androidplatform.net/')
    with connect(info['webSocketDebuggerUrl'], proxy=None) as page:
        if args.cross_city:
            cross_city()
        else:
            checks()
finally:
    adb('forward','--remove','tcp:'+port)
