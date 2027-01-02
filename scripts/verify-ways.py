"""Follow the intended sense through a second word, return and reload without duplicating a branch."""
import os
from urllib.parse import quote

from playwright.sync_api import expect, sync_playwright

base = os.getenv('KOTO_URL', 'http://127.0.0.1:4173/')
profile = "JSON.parse(localStorage.kotonoha_atelier_profile_v1)"
latest = "Object.values("+profile+".groves).sort((a,b)=>b.at-a.at)[0]"


def button(text):
    return p.get_by_role('button', name=text, exact=True)


def plant(path):
    p.goto(base+'#tree/'+quote(path), wait_until='domcontentloaded', timeout=60000)
    p.locator('.seed-orb').click()
    expect(p.locator('.twig-title h2')).to_have_text(path.split('/')[0])
    p.locator('.twig[aria-busy=true]').wait_for(state='detached')
    expect(p.locator('.twig')).to_have_count(5)
    if button('例句与释义').is_visible():
        button('例句与释义').click()
    p.locator('.tree-ways summary').click()


def fits():
    assert p.evaluate("""() => document.documentElement.scrollWidth<=innerWidth &&
        [...document.querySelectorAll('.twig-scroll,.ways-results,.ways-heading,.ways-groups')]
        .every(e=>e.scrollWidth<=e.clientWidth+1)""")


def current(word, line):
    expect(p.locator('.twig-title h2')).to_have_text(word)
    if button('例句与释义').is_visible():
        button('例句与释义').click()
    expect(p.locator('.ways-gloss')).to_have_text(line)
    p.locator('.ways-results button').first.wait_for()
    fits()


with sync_playwright() as work:
    engine = getattr(work, os.getenv('KOTO_ENGINE','chromium'))
    browser = engine.launch(executable_path=os.getenv('KOTO_BINARY',engine.executable_path))
    p = browser.new_page(viewport=dict(width=1390,height=860), reduced_motion='reduce', locale='zh-CN')
    p.set_default_timeout(25000)
    expect.set_options(timeout=25000)
    errors = []
    p.on('pageerror',lambda error:errors.append(str(error)))
    p.on('response',lambda r:errors.append((r.status,r.url)) if r.status>=400 else None)
    plant('月')
    current('月','地球の天然衛星')
    button('下一组词').click()
    expect(p.locator('.ways-more span')).to_have_text('2 / 3')
    button('下一义项').click()
    current('月','月の光')
    button('连接「月光」· 同一词集').click()
    current('月光','月の光')
    count = p.locator('.twig').count()
    p.wait_for_function(latest+".nodes[0].sense?.endsWith(':2')")
    p.reload(wait_until='domcontentloaded')
    current('月光','月の光')
    button('连接「月」· 同一词集').click()
    current('月','月の光')
    expect(p.locator('.twig')).to_have_count(count)
    button('上一义项').click()
    p.locator('.ways-groups button').filter(has_text='所属类别').click()
    button('连接「衛星」· 所属类别').click()
    expect(p.locator('.twig-title h2')).to_have_text('衛星')
    expect(p.locator('.ways-heading select')).to_have_value('2')
    print("OK 月 → 月光, reload → 月 → 衛星, no duplicate ancestor")
    p.set_viewport_size(dict(width=360,height=745))
    plant('月/2153740')
    current('月','週の2番目の日; 最初の労働日')
    expect(p.locator('.twig-title small')).to_have_text('げつ')
    p.locator('.ways-other').click()
    button('连接「月曜」· 词典参见').wait_for()
    fits()
    plant('上がる/1352290')
    p.locator('.ways-heading select').select_option('3')
    expect(p.locator('.ways-heading select')).to_have_value('3')
    p.locator('.ways-other').click()
    button('连接「下がる」· 反义对照').click()
    expect(p.locator('.twig-title h2')).to_have_text('下がる')
    expect(p.locator('.twig-cap span')).to_contain_text('反义对照')
    fits()
    assert not errors, errors[:4]
    print("OK phone 月/げつ, see-also links, 上がる → 下がる")
    browser.close()
