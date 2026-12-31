"""Mobile split view, camera controls and maps in all page orientations."""
from playwright.sync_api import sync_playwright, expect
import os

base = os.getenv('KOTO_URL', 'http://127.0.0.1:4173/')
with sync_playwright() as p:
    engine = getattr(p, os.getenv('KOTO_ENGINE','chromium'))
    browser = engine.launch(executable_path=os.getenv('KOTO_BINARY', engine.executable_path))
    page = browser.new_page(viewport={'width':390,'height':844}, reduced_motion='reduce')
    page.set_default_timeout(30000)
    expect.set_options(timeout=25000)
    errors = []
    page.on('pageerror', lambda e:errors.append(str(e)))
    page.on('response', lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
    page.goto(base+'#atlas/13104',wait_until='domcontentloaded')
    grip = page.get_by_role('separator',name='调整地图与阅读区高度')
    chart = page.locator('.atlas-map')
    body = page.locator('.atlas-journal')
    expect(body.locator('h1')).to_have_text('新宿区')
    expect(page.locator('.street-shortcut')).to_be_enabled(timeout=60000)

    def toggle(s):
        page.get_by_text(s, exact=True).first.click()

    def drag(offset):
        box = grip.bounding_box()
        x,y = box['x']+box['width']/2, box['y']+box['height']/2
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x,y+offset,steps=5)
        page.mouse.up()
        page.wait_for_function("!document.querySelector('[data-dividing]')")

    before=chart.bounding_box()['height']
    drag(-95)
    assert abs(chart.bounding_box()['height']-before+95)<6
    saved=int(grip.get_attribute('aria-valuenow'))
    drag(-245)
    expect(chart).not_to_be_visible()
    toggle('返回地图')
    expect(grip).to_have_attribute('aria-valuenow',str(saved))
    drag(450)
    expect(body).not_to_be_visible()
    drag(-250)
    expect(chart).to_be_visible()
    expect(body).to_be_visible()
    grip.press('Enter')
    expect(grip).to_have_attribute('aria-valuenow','50')
    grip.press('ArrowUp')
    expect(grip).to_have_attribute('aria-valuenow','42')
    grip.dblclick()
    expect(grip).to_have_attribute('aria-valuenow','50')
    grip.press('Home')
    expect(chart).not_to_be_visible()
    page.set_viewport_size({'width':667,'height':375})
    expect(chart).to_be_visible()
    expect(body).to_be_visible()
    page.set_viewport_size({'width':390,'height':844})
    grip.press('End')
    expect(body).not_to_be_visible()
    toggle('分屏阅读')
    expect(body.locator('h1')).to_have_text('新宿区')
    page.get_by_label('地图图层', exact=True).click()
    page.locator('.layer-options a').filter(has_text='区划沿革').click()
    expect(page.locator('.year-strip')).to_be_visible()
    page.locator('.year-strip a').last.click()
    expect(page.locator('.year-strip a').last).to_have_attribute('aria-current','date')
    page.get_by_label('切换地形视角').click()
    expect(page.get_by_label('切换地形视角')).to_have_text('斜观')
    page.get_by_label('地图图层', exact=True).click()
    page.locator('.layer-options a').filter(has_text='地名').first.click()
    toggle('到街上')
    expect(page.locator('.street-shortcut')).to_have_text('看全城')
    expect(page.locator('.street-rights')).to_be_visible()
    page.get_by_label('隐藏街巷标注').click()
    expect(page.get_by_label('显示街巷标注')).to_be_visible()
    if engine.name=='chromium' and page.evaluate("""()=>{
        const gl = document.querySelector('.atlas-ground').getContext('webgl2')
        window.deviceReset=gl?.getExtension('WEBGL_lose_context')
        return !!window.deviceReset
    }"""):
        page.evaluate("""()=>{
            const ctx=document.querySelector('.atlas-ink').getContext('2d')
            window.coverage=()=>{
                const pixels=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data
                let n=0
                for(let i=3;i<pixels.length;i+=64)if(pixels[i]>250)n++
                return n/(pixels.length/64)
            }
            deviceReset.loseContext()
        }""")
        page.wait_for_function('coverage() > .95')
        expect(body.locator('h1')).to_have_text('新宿区')
        page.evaluate("deviceReset.restoreContext()")
        page.wait_for_function('coverage() < .75')
        expect(page.locator('.street-shortcut')).to_have_text('看全城')
    toggle('看全城')
    page.get_by_label('回到全国', exact=True).click()
    expect(body.locator('h1')).to_contain_text('日本風土誌')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    assert not errors, errors
    print(engine.name,'OK: drag, keys, rotation, layer dates, camera, streets, reset')
    browser.close()
