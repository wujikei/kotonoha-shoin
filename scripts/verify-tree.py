"""Plant from each entry point and follow an excerpt into its original recording."""
import json
import os
import re
from pathlib import Path
from urllib.parse import quote

from playwright.sync_api import expect, sync_playwright

url = os.getenv("KOTO_URL", "http://127.0.0.1:4173/")
profile = "JSON.parse(localStorage.kotonoha_atelier_profile_v1)"
archive = "Object.values(" + profile + ".groves).sort((a,b)=>b.at-a.at)"
hashes = json.loads(Path("src/data/weave.json").read_bytes())
tales = json.loads(Path("src/data/recitals.json").read_bytes())


def button(label):
    return page.get_by_role("button", name=label, exact=True)


def fits():
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), page.url


def saved(total=None):
    if total is not None:
        page.wait_for_function("count=>" + archive + ".length===count", arg=total)
    return page.evaluate(archive)


def open_tree(term=""):
    page.goto(url + "#tree" + ("/" + quote(term) if term else ""), wait_until="domcontentloaded", timeout=60000)
    page.locator(".seed-orb").wait_for()
    fits()


def grow(name, count=5):
    expect(page.locator(".twig-title h2")).to_have_text(name)
    page.wait_for_selector(".twig[aria-busy=true]", state="detached")
    if count:
        expect(twigs).to_have_count(count)
    fits()


def plant(term, expected=None, count=5):
    if not field.is_visible():
        button("新种子").click()
    field.fill(term)
    field.press("Enter")
    grow(expected or term, count)


def center(locator):
    b = locator.bounding_box()
    return b["x"]+b["width"]/2, b["y"]+b["height"]/2


def excerpt(word, reading, book):
    refs = json.loads(Path(f"public/weave/{ord(word[0]) % len(hashes)}.json").read_bytes())
    choices = [r for r in refs[word]["b"] if r[0] == reading]
    i, record = next((i, r) for i, r in enumerate(choices) if r[1] == book)
    _, _, p, cue, line, target, _ = record
    page.locator(".book-slip summary").click()
    w = page.locator(".witness")
    w.wait_for()
    if len(choices)>3:
        picker = page.get_by_role("combobox", name="选择原文出处")
        expect(picker.locator("option")).to_have_count(len(choices))
        picker.select_option(str((i-1) % len(choices)))
        page.locator(".book-slip .tree-source").first.locator(".next-example").click()
        expect(picker).to_have_value(str(i))
    else:
        for _ in range(i):
            page.locator(".book-slip .tree-source").first.locator(".next-example").click()
    expect(w.locator("mark").first).to_contain_text(target[0])
    clean = w.locator(".grove-line").evaluate("""e=>{
        const t=e.cloneNode(true); t.querySelectorAll('rt').forEach(x=>x.remove()); return t.textContent;
    }""")
    assert clean == re.sub("￹([^￺]+)￺[^￻]+￻", r"\1", line), (clean, line)
    if p < 0:
        tracks = json.loads(Path("src/data/lanternAudio.json").read_bytes())
        position = cue
        for track in tracks:
            offsets = track["starts"]
            if position < len(offsets):
                break
            position -= len(offsets)
        link = f"#reading/along/{book}/{cue+1}"
    else:
        track = tales[book]["pages"][p]
        offsets = [v[0] for v in track["phrases"]]
        position = cue
        link = f"#reading/book/{book}/{p+1}"
    assert w.locator(".excerpt-source").get_attribute("href").startswith(link)
    start, stop = (offsets+[track["length"]])[position:position+2]
    for label, rate in [("听这一段", 1), ("慢放", .75)]:
        page.evaluate("window.logs=[]")
        w.get_by_role("button", name=label).click()
        page.wait_for_function("()=>logs.length>0", timeout=45000)
        path, ms, speed = page.evaluate("logs[0]")
        assert track["voice"] in path and speed == rate and abs(ms-start) < 280, (path, ms, start, speed)
        if rate == 1:
            expect(w.get_by_role("button", name=label)).to_be_visible(timeout=30000)
            end = page.evaluate("window.stopped")
            assert end and abs(end-stop) < 320, (book, end, stop)
        else:
            button("停止播放").click()
    fits()
    previous = page.evaluate(profile+".bookPages")
    w.locator(".excerpt-source").click()
    if p < 0:
        expect(page.locator(".lantern-line[aria-current=step]")).to_contain_text("どっさり")
    else:
        span = page.locator(".reading-phrase")
        expect(span).to_be_in_viewport()
        assert span.evaluate("""e=>{
            const t=e.cloneNode(true); t.querySelectorAll('rt').forEach(x=>x.remove()); return t.textContent.trim();
        }""") == clean
        page.evaluate("window.logs=[]")
        button("从这句连听").click()
        button("暂停朗读").click()
        ms = page.evaluate("logs[0][1]")
        assert abs(ms-start) < 280, (ms,start)
    assert page.evaluate(profile+".bookPages") == previous
    page.get_by_role("link", name="回到词树").click()
    grow(word)
    if page.viewport_size["width"] > 1000:
        page.locator(".book-slip summary").click()
        for _ in range(i):
            page.locator(".book-slip .tree-source").first.locator(".next-example").click()


with sync_playwright() as pw:
    engine = getattr(pw, os.getenv("KOTO_ENGINE", "chromium"))
    browser = engine.launch(executable_path=os.getenv("KOTO_BINARY", engine.executable_path))
    page = browser.new_page(viewport={"width": 1366, "height": 850}, reduced_motion="reduce", locale="zh-CN")
    page.set_default_timeout(18000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    page.add_init_script("""
        window.logs=[];
        const play=HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play=function(){
          this.addEventListener("playing",()=>logs.push([this.src,this.currentTime*1000,this.playbackRate]),{once:true});
          this.addEventListener("pause",()=>{window.stopped=this.currentTime*1000},{once:true});
          return play.call(this);
        };
        addEventListener('speech-unavailable',e=>logs.push(['unavailable',e.detail,0]));
    """)
    twigs = page.locator(".twig")
    field = page.get_by_role("combobox", name="寻找词树种子")
    open_tree()
    initial = page.locator(".seed-bowl").inner_text()
    button("换一批种子").click()
    assert initial != page.locator(".seed-bowl").inner_text()
    page.locator(".seed-orb").click()
    grow("月")
    first = set(twigs.locator("b").all_text_contents())
    button("以此另种").click()
    saved(2)
    grow("月")
    assert set(twigs.locator("b").all_text_contents()) != first
    excerpt("月", "つき", "hananoki")
    page.locator(".slip-links button").filter(has_text="縁側").first.click()
    grow("縁側", 6)
    assert saved()[0]["nodes"][-1]["via"] == "书中同句"
    button("加入复习").click()
    expect(button("已加入复习")).to_be_disabled()
    page.locator(".twig-trail button").first.click()
    button("收枝").click()
    grow("月", 1)
    button("在树中查找").click()
    query = page.get_by_role("searchbox", name="找树上的词")
    query.fill("えんがわ")
    query.press("Enter")
    grow("縁側", 6)
    button("撤回上一步").click()
    grow("月", 1)
    button("展开原枝").click()
    grow("月", 6)
    button("再长一枝").click()
    grow("月", 7)
    selected = twigs.nth(1)
    x, y = center(selected)
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x+78, y+19, steps=6)
    page.mouse.up()
    expect(button("整理")).to_be_visible()
    grow("月", 7)
    assert saved()[0]["nodes"][1]["offset"][0] > 35
    button("整理").click()
    grow("月", 7)
    selected.click()
    expect(twigs.nth(7)).to_be_visible()
    page.wait_for_selector(".twig.opening", state="detached")
    button("看全树").click()
    view = page.locator(".canopy-plane")
    pct = page.locator(".tree-pct")
    before = pct.inner_text()
    view.press("+")
    expect(pct).not_to_have_text(before)
    view.press("0")
    page.mouse.move(210, 278)
    before = pct.inner_text()
    page.mouse.wheel(0, -210)
    expect(pct).not_to_have_text(before)
    print("OK replant, sentence, slow clip, FSRS, collapse/find, drag, undo and zoom")
    plant("き")
    assert saved(3)[0]["nodes"][0]["key"] == "k:き"
    plant("わけではない")
    assert saved(4)[0]["nodes"][0]["key"].startswith("p:")
    expect(page.locator(".twig-inside a[href^='#path/']").first).to_be_visible()
    for _ in range(3):
        twigs.first.click()
        page.wait_for_selector(".twig.opening", state="detached")
    if twigs.count() > 12:
        expect(page.locator(".tree-map")).to_be_visible()
    button("新种子").click()
    field.fill("あ")
    field.fill("は")
    field.fill("秋空")
    field.press("Enter")
    grow("秋空")
    assert saved(5)[0]["nodes"][0]["key"] == "d:2571380"
    plant("閉める")
    page.locator(".book-slip summary").click()
    page.locator(".slip-links button").filter(has_text="閉まる").first.click()
    grow("閉まる", None)
    phrase = "雨の夜に猫と月を見に行こう"
    plant(phrase)
    assert saved(7)[0]["nodes"][0]["key"].startswith("x:")
    page.reload(wait_until="domcontentloaded")
    grow(phrase)
    button("我的词树").click()
    button("删除词树 "+phrase).click()
    button("确定删除").click()
    saved(6)
    button("我的词树").click()
    page.locator(".tree-ledger").get_by_text("秋空", exact=True).click()
    grow("秋空")
    print("OK sound, grammar, typing, dictionary, transitive pair, free seed and archive")
    page.set_viewport_size({"width": 360, "height": 760})
    open_tree("月/2153740")
    expect(page.locator(".seed-orb small")).to_have_text("げつ")
    page.locator(".seed-orb").click()
    grow("月")
    assert saved(7)[0]["nodes"][0]["reading"] == "げつ"
    open_tree("雪/1386500")
    page.locator(".seed-orb").click()
    grow("雪")
    button("例句与释义").click()
    excerpt("雪", "ゆき", "tebukuro")
    if engine.name == "chromium":
        cdp = page.context.new_cdp_session(page)
        cdp.send("Emulation.setTouchEmulationEnabled", {"enabled": True})
        x, y = center(view)
        before = pct.inner_text()
        for offset in (30, 42, 68, 96):
            cdp.send("Input.dispatchTouchEvent", {"type": "touchStart" if offset == 30 else "touchMove",
                "touchPoints": [{"x": x+v*offset, "y": y, "id": v+1} for v in (-1, 1)]})
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        expect(pct).not_to_have_text(before)
        grow("雪")
        cdp.detach()
    for width, height in [(320, 680), (768, 480), (430, 900)]:
        page.set_viewport_size({"width": width, "height": height})
        button("看全树").click()
        fits()
    page.goto(url+"#vault/settings")
    backup = page.locator(".backup input[type=file]")
    with page.expect_download() as ready:
        button("导出记录").click()
    record = ready.value.path().read_bytes()
    old = saved(8)
    button("重置本机记录").click()
    button("确认重置").click()
    saved(0)
    backup.set_input_files({"name":"wordtree.json", "mimeType":"application/json", "buffer":record})
    button("合并进度").click()
    button("确认合并").click()
    assert saved(8) == old
    assert not errors, errors[:3]
    browser.close()
    print("OK alternative reading, guided story cue, phone, archive round trip")
