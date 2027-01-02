"""Emulate Android shelf acknowledgements to test interrupted and successful collection downloads."""
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def button(name):
    return page.get_by_role('button',name=name,exact=True)


def next_action(command, key=None):
    page.wait_for_function("requests.length")
    action = page.evaluate("requests.shift()")
    assert action['type']==command,action
    if key:
        assert action['key']==key,action


def notify(kind,key='',message='',received=0,ready=False):
    page.evaluate("""({type,key,message,received,ready})=>{
       const v=catalog.packs.find(p=>p.key===key)
       if(v){v.received=received;v.ready=ready}
       const notice=type==='shelf'?{type,state:catalog,message}:{type,id:key,received,message}
       phone.postMessage(JSON.stringify(notice))
    }""",dict(type=kind,key=key,message=message,received=received,ready=ready))


origin='https://appassets.androidplatform.net/'
base=os.getenv('KOTO_URL','http://127.0.0.1:4173/')
index=json.loads(Path('.work/android/shelf.json').read_bytes())
volumes={i['key']:i for i in index['packs']}
volumes['tales-fairy']['ready']=True
volumes['tales-train']['received']=100000000
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=pw.chromium.executable_path)
    page=browser.new_page(locale='zh-CN',viewport=dict(width=320,height=725),reduced_motion='reduce')
    page.set_default_timeout(20000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def serve(route):
        response=route.fetch(url=route.request.url.replace(origin,base))
        route.fulfill(response=response)
    page.route(origin+'**',serve)
    page.add_init_script("window.shoinEdition="+json.dumps(index))
    page.goto(origin+'#vault/settings',wait_until='domcontentloaded',timeout=60000)
    page.locator('.pocket-shelf').wait_for()
    page.evaluate("""()=>{
      const relay=new MessageChannel()
      window.catalog=structuredClone(shoinEdition)
      window.requests=[]
      window.phone=relay.port1
      phone.onmessage=({data})=>{
        const action=JSON.parse(data)
        if(['download','pauseDownload'].includes(action.type))requests.push(action)
      }
      window.postMessage('shoin',location.origin,[relay.port2])
    }""")
    page.locator('.pocket-shelf summary',has_text='童话原声').click()
    button('补齐童话原声').click()
    next_action('download','tales-train')
    notify('progress','tales-train',received=100000000)
    expect(page.locator('.collecting')).to_contain_text('还剩 3 卷')
    button('暂停全部').click()
    next_action('pauseDownload')
    notify('shelf','tales-train','已暂停。',110000000)
    expect(button('补齐童话原声')).to_be_enabled()
    button('补齐童话原声').click()
    next_action('download','tales-train')
    page.evaluate("location.hash='home'")
    page.locator('.cover-choices').wait_for()
    notify('shelf','tales-train',ready=True)
    next_action('download','tales-first')
    notify('shelf','tales-first','空间不足，请先腾出空间。')
    page.evaluate("location.hash='vault/settings'")
    expect(page.locator('.pocket-shelf output')).to_contain_text('空间不足')
    page.locator('.pocket-shelf summary',has_text='童话原声').click()
    button('补齐童话原声').click()
    next_action('download','tales-first')
    notify('shelf','tales-first',ready=True)
    next_action('download','tales-folk')
    notify('shelf','tales-folk',ready=True)
    expect(page.locator('.pocket-shelf output')).to_contain_text('均已校验装入')
    expect(button('补齐童话原声')).to_have_count(0)
    expect(page.locator('.pocket-shelf summary',has_text='童话原声')).to_contain_text('4 / 4')
    button('补齐词典语音').click()
    first=min((i for i in index['packs'] if i['key'].startswith('dict-')),key=lambda v:v['bytes'])
    next_action('download',first['key'])
    notify('progress',first['key'],received=first['bytes'])
    button('暂停全部').click()
    next_action('pauseDownload')
    notify('shelf',first['key'],ready=True)
    expect(button('补齐词典语音')).to_be_enabled()
    assert page.evaluate("!requests.length && document.documentElement.scrollWidth<=innerWidth")
    assert not errors,errors[:6]
    print('OK shelf: skip installed, resume partial first, pause, leave settings, space failure, complete and cancel during checksum')
    browser.close()
