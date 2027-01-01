"""Transfer a desktop backup to a phone-sized browser without access to real user data."""
import json
import os
from datetime import date, timedelta
from playwright.sync_api import sync_playwright, expect

base=os.getenv('KOTO_URL','http://127.0.0.1:4173/')
name=os.getenv('KOTO_ENGINE','chromium')
key='kotonoha_atelier_profile_v1'
today=date.today()
card=dict(cardId='kana-青',due=3000,stability=2,difficulty=4,elapsedDays=1,scheduledDays=2,
          reps=4,lapses=0,state=2,lastReview=1000)
local=dict(kanaMastered=['あ','え'],stampedDates=[str(today)],theme='yozakura',fsrsCards={'kana-青':card},
           lessons=[1],currentLesson=2,lessonSteps={'2':3},bookPages={'kokoro':7},lastBook='kokoro',
           contrastSets=['シツ'],bookmarks={'kokoro':[7,16]},listeningBest={'1':4},xp=120,todaySeconds=70,todayMinutes=1,
           atlasLines=['26100'],atlasReplies=['26100'],atlasVoices=['26100:0'],echoes=[1],passagesRead=['book:lemon'])
file=dict(kanaMastered=['い','あ'],stampedDates=[str(today-timedelta(days=1))],theme='ukiyo',
          fsrsCards={'kana-青':dict(card,lastReview=2000,reps=5,due=9000),'kana-空':dict(card,cardId='kana-空')},
          lessons=[1,2],currentLesson=3,lessonSteps={'2':2,'3':1},wordLessons=[1,3],bookPages={'kokoro':24,'lemon':1},
          lastBook='lemon',bookmarks={'kokoro':[11,16],'lemon':[0]},xp=150,todaySeconds=66,todayMinutes=1,
          contrastSets=['シツ','ねれわ'],atlasLines=['26100','46218'],atlasVoices=['26100:1','26100:1'],echoes=[1,2],listeningBest={'1':2})

with sync_playwright() as p:
    engine=getattr(p,name)
    browser=engine.launch(executable_path=os.getenv('KOTO_BINARY',engine.executable_path))
    page=browser.new_page(viewport={'width':320,'height':662})
    page.set_default_timeout(40000)
    expect.set_options(timeout=30000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("if(!localStorage.getItem('%s'))localStorage.setItem('%s',JSON.stringify(%s));"%(key,key,json.dumps(local)))
    page.goto(base+'#vault/settings')
    panel=page.locator('.backup')
    choose=panel.locator('input[type=file]')
    dialog=panel.locator('dialog')
    btn=lambda title:panel.get_by_role('button',name=title,exact=True)
    record=lambda:page.evaluate('k=>JSON.parse(localStorage.getItem(k))',key)
    def attach(data):
        choose.set_input_files(dict(name='记录.json',mimeType='application/json',buffer=json.dumps(data).encode()))
    expect(panel).to_be_visible(timeout=35000)
    with page.expect_download() as event:
        btn('导出记录').click()
    original=json.loads(event.value.path().read_bytes())
    assert original['lessons']==[1]
    assert original['wordLessons']==[]
    attach(dict(file,wordLessons=[0,41]))
    expect(panel.get_by_role('status')).to_contain_text('格式不完整')
    assert record()==original
    attach(dict(file,atlasVoices=['26100:3']))
    expect(panel.get_by_role('status')).to_contain_text('格式不完整')
    assert record()==original
    attach({})
    expect(panel.get_by_role('status')).to_contain_text('格式不完整')
    assert record()==original
    attach(file)
    expect(dialog).to_be_visible()
    expect(btn('合并进度')).to_have_attribute('aria-pressed','true')
    expect(dialog.locator('tr').filter(has_text='掌握假名').locator('td')).to_have_text(['2','2','3'])
    expect(dialog.locator('tr').filter(has_text='听后拼句').locator('td')).to_have_text(['1','1','2'])
    assert dialog.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    btn('整份替换').click()
    expect(dialog.locator('tr').filter(has_text='掌握假名').locator('td:last-child')).to_have_text('2失去 1')
    expect(dialog.locator('[data-loss=true]').first).to_be_visible()
    btn('取消').click()
    assert record()==original
    attach(file)
    page.evaluate("""()=>{window.saveWrite=Storage.prototype.setItem;
      Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}}""")
    btn('确认合并').click()
    expect(dialog.get_by_role('alert')).to_be_visible()
    assert record()==original
    page.evaluate('()=>{Storage.prototype.setItem=window.saveWrite}')
    btn('确认合并').click()
    expect(dialog).to_have_count(0)
    merged=record()
    assert merged['atlasVoices']==['26100:0','26100:1']
    assert merged['contrastSets']==['シツ','ねれわ']
    assert merged['theme']=='yozakura' and merged['currentLesson']==3
    assert merged['bookmarks']=={'kokoro':[7,11,16],'lemon':[0]} and merged['bookPages']['kokoro']==24
    assert merged['fsrsCards']==file['fsrsCards'] and merged['lessons']==[1,2]
    assert merged['listeningBest']=={'1':4} and merged['lessonSteps']=={'2':3,'3':1}
    assert merged['wordLessons']==[1,3]
    assert merged['streakDays']==2 and merged['xp']==150 and merged['todaySeconds']==70
    assert merged['atlasLines']==['26100','46218'] and merged['atlasReplies']==['26100']
    btn('撤销').click()
    expect(panel.get_by_role('status')).to_contain_text('操作前')
    assert record()==original
    attach(file)
    btn('整份替换').click()
    btn('确认替换').click()
    assert record()['theme']=='ukiyo' and record()['bookmarks']==file['bookmarks']
    panel.locator('summary').filter(has_text='粘贴 JSON').click()
    panel.get_by_label('备份文本').fill(json.dumps(original,ensure_ascii=False))
    btn('预览记录').click()
    btn('确认合并').click()
    assert record()['fsrsCards']==merged['fsrsCards']
    assert record()['bookmarks']==merged['bookmarks']
    snapshot=record()
    attach(file)
    btn('确认合并').click()
    page.reload()
    expect(panel).to_be_visible(timeout=35000)
    assert snapshot==record()
    assert not errors, errors
    browser.close()
print(name,'OK backup, preview, storage failure, merge, undo, replacement and repeated import')
