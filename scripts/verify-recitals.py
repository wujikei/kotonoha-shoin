"""Check a complete printed reading, the two ways to start it and actual audio controls."""
import json
import os
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


url = os.getenv("KOTO_URL", "http://127.0.0.1:4173/")
recording = json.loads(Path("src/data/recitals.json").read_bytes())["gon"]
tracks = recording["pages"]
with sync_playwright() as pw:
    engine = getattr(pw, os.getenv("KOTO_ENGINE", "chromium"))
    browser = engine.launch(executable_path=os.getenv("KOTO_BINARY", engine.executable_path))
    page = browser.new_page(viewport={"width": 360, "height": 760}, reduced_motion="reduce")
    page.set_default_timeout(30000)
    requests, errors = [], []
    page.on("request", lambda r: requests.append(r.url))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""
      window.clips = [];
      window.reserved = [];
      const AudioClass = window.Audio;
      window.Audio = new Proxy(AudioClass, {
        construct(target,args) {
          const a = new target(...args);
          reserved.push(a);
          return a;
        }
      });
      window.synthetic = false;
      if (window.speechSynthesis) speechSynthesis.speak = () => window.synthetic = true;
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function(...args) {
        if (!clips.includes(this)) clips.push(this);
        return play.apply(this, args);
      };
    """)

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    def hear(n):
        page.wait_for_function("""stem=>{
            const a=clips.at(-1);
            return a?.src.endsWith(stem+'.flac') && !a.paused && a.currentTime>.04;
        }""", arg=tracks[n]["voice"])

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")

    page.goto(url + "#reading/listen", wait_until="domcontentloaded", timeout=60000)
    button("听第一页 · ごん狐").click()
    hear(0)
    fits()
    page.locator(".recital-list a[href='#reading/book/gon']").click()
    expect(page.locator(".recital-start")).to_contain_text("全书")
    assert page.evaluate("clips.at(-1).paused")
    button("从本页连听").click()
    hear(0)
    fits()
    expect(page.locator(".speaking .reading-phrase")).to_have_count(1)
    page.get_by_label("朗读速度", exact=True).select_option("0.85")
    assert page.evaluate("clips.at(-1).playbackRate===.85")
    button("暂停朗读").click()
    expect(button("继续朗读")).to_be_visible()
    assert page.evaluate("clips.at(-1).paused")
    button("下一段").click()
    expect(page.locator(".original-lines p").nth(1)).to_have_class(re.compile(r"\bspeaking\b"))
    assert abs(page.evaluate("clips.at(-1).currentTime") - tracks[0]["starts"][1] / 1000) < .12
    button("上一段").click()
    expect(page.locator(".original-lines p").first).to_have_class(re.compile(r"\bspeaking\b"))
    long_line = page.locator(".original-lines p").nth(2)
    original = long_line.text_content()
    first, second = [ms for ms,line,_ in tracks[0]["phrases"] if line == 2][:2]
    position=page.get_by_role("slider", name="本页朗读进度")
    position.fill(str((first//250+1)*250))
    phrase = long_line.locator(".reading-phrase")
    expect(phrase).to_contain_text("その中山から")
    position.fill(str((second//250+3)*250))
    expect(phrase).to_contain_text("ごんは")
    assert long_line.text_content() == original
    assert button("重听这句").bounding_box()["y"] < 170
    button("重听这句").click()
    hear(0)
    assert abs(page.evaluate("clips.at(-1).currentTime") - second/1000)<.5
    button("暂停朗读").click()
    button("继续朗读").click()
    hear(0)
    page.evaluate("() => {const a=clips.at(-1);a.currentTime=a.duration-8}")
    page.wait_for_function("id=>reserved.some(a=>a.src.endsWith(id+'.flac'))", arg=tracks[1]['voice'])
    page.evaluate("() => {const a=clips.at(-1);a.currentTime=a.duration-.23}")
    hear(1)
    expect(page.locator(".recital-controls")).to_contain_text("第 2 页")
    assert page.evaluate("clips.filter(a=>!a.paused).length===1 && clips.at(-1).playbackRate===.85")
    assert page.evaluate("id=>reserved.filter(a=>a.src.endsWith(id+'.flac')).length===1", tracks[1]["voice"])
    button("停止朗读").click()
    expect(page.locator(".recital-controls")).to_have_count(0)
    expect(page.locator(".speaking")).to_have_count(0)
    assert page.evaluate("clips.every(a=>a.paused)")
    button("朗读此页").click()
    hear(1)
    page.evaluate("() => {const a=clips.at(-1);a.currentTime=a.duration-.22}")
    expect(page.locator(".recital-controls")).to_have_count(0)
    assert page.evaluate("clips.length===4 && clips.at(-1).ended")
    assert not page.evaluate("id=>reserved.some(a=>a.src.endsWith(id+'.flac'))", tracks[2]["voice"])
    button("朗读此页").click()
    hear(1)
    page.goto(url + "#reading")
    expect(page.locator(".library-tabs")).to_be_visible()
    assert page.evaluate("clips.every(a=>a.paused) && !synthetic")
    assert not any("/reading-voice/" in path for path in requests)
    assert not errors, errors
    print(engine.name, "OK: phrases, replay, pause, paragraph seek, tempo, warm auto-turn, single page, exit")
    browser.close()
