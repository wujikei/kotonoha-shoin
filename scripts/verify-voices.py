"""Same intention, two listeners. Use the page controls against a throwaway profile."""
import os
from playwright.sync_api import sync_playwright, expect

base=os.getenv('KOTO_URL','http://127.0.0.1:4173/')
name=os.getenv('KOTO_ENGINE','chromium')
with sync_playwright() as p:
    engine=getattr(p,name)
    browser=engine.launch(executable_path=os.getenv('KOTO_BINARY',engine.executable_path))
    page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:errors.append((r.url,r.status)) if r.status>=400 else None)
    page.set_default_timeout(45000)
    expect.set_options(timeout=26000)
    page.add_init_script("""
      const key='kotonoha_atelier_profile_v1';
      if (!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({
        theme:'yozakura',kanaMastered:['い'],fsrsCards:{},stampedDates:[],atlasReplies:['01100']
      }));
      window.tracks=[];
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){
        this.addEventListener('playing',()=>tracks.push([this.currentSrc,this.playbackRate]),{once:true});
        return play.call(this);
      };
      const ctx=CanvasRenderingContext2D.prototype;
      const paint=ctx.fillText;
      ctx.fillText=function(s,x,y,...args){
        if(this.canvas.classList.contains('atlas-ink')&&/^[2-9]$/.test(s))window.dot=[x,y];
        return paint.call(this,s,x,y,...args);
      };
    """)
    get=page.locator
    def click(t):page.get_by_text(t,exact=True).first.click()
    def btn(t):return page.get_by_role('button',name=t,exact=True)
    def profile():return page.evaluate("JSON.parse(localStorage.getItem('kotonoha_atelier_profile_v1'))")
    def fits():
        page.wait_for_function("document.fonts.status==='loaded'",polling=80)
        assert page.evaluate("""()=>[...document.querySelectorAll('html,.voices,.atlas-journal,.voice-stage,.voice-pieces,.voice-current,.voice-strip')].every(e=>e.scrollWidth<=e.clientWidth+1)""")
    def piece(s):get('.voice-pieces').get_by_text(s,exact=True).first.click()
    def tracks(n):
        page.wait_for_function("n=>tracks.length>=n",arg=n,polling=50)
        return page.evaluate("tracks")
    page.goto(base+'#atlas',wait_until='domcontentloaded')
    get('a[href="#atlas/voice"]').first.click()
    expect(get('.voice-home li')).to_have_count(32)
    expect(get('.voice-feature')).to_be_in_viewport(ratio=.92)
    fits()
    if name=='chromium':
        page.wait_for_function("!!window.dot")
        pos=page.evaluate("window.dot")
        get('canvas.atlas-ink').tap(position={'x':pos[0],'y':pos[1]})
        dialog=get('dialog.map-neighbors')
        expect(dialog).to_be_visible()
        assert dialog.locator('b').count()>=2
        btn('在地图上拉近').click()
        expect(dialog).to_have_count(0)
    click('许可')
    expect(get('.voice-home li')).to_have_count(8)
    expect(get('.voice-home nav [aria-current]')).to_have_text('许可')
    # A slow article must not block discovery of its album; the wrong lead must never flash up.
    page.evaluate("""()=>{
      const original=window.fetch;
      window.fetch=async function(url,...args){
        const path=String(url);
        const result=original.call(this,url,...args);
        if(path.endsWith('/atlas/field/27.json'))await new Promise(ready=>window.finishArticle=ready);
        if(path.endsWith('/atlas/pictures/27.json')){await result;window.receivedAlbum=true}
        return result;
      };
    }""")
    get('.voice-home li a[href$="/27100"]').click()
    page.wait_for_function("window.finishArticle&&window.receivedAlbum",polling=80)
    expect(get('.voice-open .field-photo img')).to_have_count(0)
    page.evaluate("finishArticle()")
    expect(get('.voice-title h1')).to_have_text('快门以后的事')
    expect(get('.voice-parts [aria-pressed=true]')).to_contain_text('好友')
    expect(get('.voice-open .field-photo img')).to_be_visible()
    expect(get('.voice-open .field-photo img')).to_have_attribute('src','/atlas/photo/754.jpg')
    expect(get('.voice-back .atlas-prose')).to_contain_text('日本桥')
    click('对听')
    a,b=tracks(2)[:2]
    assert all(x[0].endswith('.wav') for x in (a,b)) and a[0]!=b[0] and b[1]==1
    expect(get('.voice-sample')).to_have_text('この写真をネットに載せてもいいですか。')
    click('慢速')
    assert tracks(3)[-1]==[b[0],.78]
    click('读音')
    click('译文')
    expect(get('.voice-current p')).to_contain_text('发到网上')
    expect(get('.voice-current rt').first).to_have_text('しゃしん')
    btn('ネット加入复习').click()
    expect(btn('ネット已加入复习')).to_be_disabled()
    card=profile()['savedWords']['fudoki:ネット:ねっと']
    assert card['example']=='この写真をネットに載せてもいいですか。'
    page.set_viewport_size({'width':320,'height':680})
    click('听后拼句')
    expect(get('.voice-sample')).to_have_count(0)
    expect(get('.voice-pieces button')).to_have_count(4)
    expect(get('.voice-pieces rt').first).to_be_visible()
    fits()
    click('读音')
    piece('写真を')
    click('退一格')
    piece('この')
    piece('ネットに')
    piece('写真を')
    piece('載せてもいいですか')
    expect(get('.voice-feedback')).to_contain_text('第 2 块')
    assert not profile()['atlasVoices']
    click('从这里重拼')
    expect(get('.voice-strip button')).to_have_count(1)
    click('提示')
    expect(get('.voice-pieces [data-hint=true]')).to_have_text('写真を')
    piece('写真を')
    piece('ネットに')
    piece('載せてもいいですか')
    expect(get('.voice-win')).to_contain_text('和录音一样')
    assert profile()['atlasVoices']==['27100:1']
    assert profile()['atlasReplies']==['01100']
    page.reload(wait_until='domcontentloaded')
    expect(get('.voice-top .atlas-shelfmark')).to_contain_text('1 / 16')
    expect(get('.voice-parts [aria-pressed=true]')).to_contain_text('好友')
    click('听后拼句')
    page.get_by_role('button',name='この',exact=True).press('Enter')
    piece('写真')
    piece('ネットに')
    piece('載せていい')
    expect(get('.voice-win')).to_contain_text('两种说法')
    assert profile()['atlasVoices']==['27100:1','27100:0']
    fits()
    get('.voice-win a').click()
    expect(get('.voice-open')).not_to_have_attribute('data-city','27100')
    get('.voice-top a').click()
    expect(get('.voice-home nav [aria-current]')).to_have_text('许可')
    get('.voice-home li a[href$="/27100"]').click()
    get('.voice-back .walk-entrances a').first.click()
    expect(get('.shelf-links [aria-current]')).to_have_text('小志')
    get('a[href="#atlas/voice/27100"]').first.click()
    expect(get('.voice-top .atlas-shelfmark')).to_contain_text('2 / 64')
    assert not errors,errors
    browser.close()
    print(name,'OK two readings, real audio, mobile layout, mistakes, partial retry, card, filter, profile, local article')
