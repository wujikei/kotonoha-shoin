"""Check the test build on a running Android emulator. Does not require a microphone."""
import argparse
import itertools
import json
import subprocess
import time
from urllib.request import urlopen
from websockets.sync.client import connect

serial = argparse.ArgumentParser()
serial.add_argument('emulator', help='adb serial, e.g. emulator-5556')
target = serial.parse_args().emulator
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


def checks():
    wait('window.shoinEdition?.packs.length === 9')
    for url in ('/books/abe.json','/atlas/streets/0/221404.dat'):
        assert js("""(async()=>{
          const url=%s;
          const full=new Uint8Array(await (await fetch(url)).arrayBuffer());
          const response=await fetch(url,{headers:{'X-Shoin-Range':'bytes=400-408'}});
          const data=new Uint8Array(await response.arrayBuffer());
          return response.status===206 && data.length===9 && data.every((b,i)=>b===full[400+i]);
        })()""" % json.dumps(url)), url
    assert js("""new Promise(resolve=>{
        const a=new Audio('/voices/00049446ddc4e3.flac');
        a.onended=()=>resolve(a.duration>.5);a.onerror=()=>resolve(false);a.play();
        setTimeout(()=>resolve(false),8000);
    })""")
    print('Byte ranges and lossless audio OK', flush=True)
    visit('#learn/1', "!!document.querySelector('.lesson-stage')")
    if js("!!document.querySelector('.course-done')"):
        press('重温本课')
    if js("!!document.querySelector('.lesson-actions .text-link')"):
        js("document.querySelector('.lesson-desk header li button').click()")
        wait("!document.querySelector('.lesson-actions .text-link')")
    press('下一步')
    press('录下自己的读法')
    wait("document.querySelector('dialog')?.innerText.includes('开始录音')")
    adb('shell','input','keyevent','4')
    wait("!document.querySelector('dialog')")
    visit('#reading/book/sangoku/1900',"document.querySelector('.original-lines')?.innerText.includes('司馬懿')")
    visit('#reading/book/yoake',"document.body.innerText.includes('夜明け前') && !!document.querySelector('.original-lines')")
    press('目录与跳页')
    press('最后一页')
    wait("document.querySelector('.original-lines')?.innerText.includes('第二部――終')")
    visit('#atlas/road/R001/46',"""document.body.innerText.includes('庄野') &&
        [...document.images].some(i=>i.src.includes('/prints/')&&i.naturalWidth>=4000)""")
    visit('#atlas/13104', "document.body.innerText.includes('新宿区')")
    press('到街上')
    wait("document.body.innerText.includes('看全城')")
    visit('#vault/settings',"document.querySelectorAll('.pocket-shelf li').length===9")


counter = itertools.count(1)
pid = adb('shell','pidof','jp.kotonoha.shoin.dev')
if not pid.isdigit():
    raise SystemExit('Open the debug build first.')
port = adb('forward','tcp:0','localabstract:webview_devtools_remote_' + pid)
try:
    with urlopen('http://127.0.0.1:' + port + '/json/list', timeout=8) as data:
        info = next(p for p in json.load(data) if p['type']=='page')
    assert info['url'].startswith('https://appassets.androidplatform.net/')
    with connect(info['webSocketDebuggerUrl'], proxy=None) as page:
        checks()
finally:
    adb('forward','--remove','tcp:'+port)
