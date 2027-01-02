"""Exercise dictionary-only readings, including a failed request and a superseded one."""

import hashlib
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base = os.getenv("KOTO_URL", "http://127.0.0.1:4173/")
engine = os.getenv("KOTO_ENGINE", "chromium")


def cut(text):
    bucket = 0
    for c in text:
        bucket = (bucket * 31 + ord(c)) & 255
    table = json.loads(Path(f"public/word-audio/{bucket}.json").read_bytes())
    block, start, length = table[text]
    url = "/diction/" + block[0] + "/" + block[1:] + ".dat"
    with Path("public" + url).open("rb") as f:
        f.seek(start)
        clip = f.read(length)
    assert clip[:4] == b"fLaC"
    return [url, f"bytes={start}-{start+length-1}"], hashlib.sha256(clip).hexdigest()


with sync_playwright() as pw:
    driver = getattr(pw, engine)
    browser = driver.launch(executable_path=os.getenv("KOTO_BINARY", driver.executable_path))
    page = browser.new_page(viewport={"width": 360, "height": 760}, reduced_motion="reduce")
    page.set_default_timeout(20000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.add_init_script("""
        window.clips = [];
        window.reads = [];
        window.failed = [];
        window.loadedModel = false;
        const realFetch = window.fetch;
        window.fetch = (file, init) => {
          const path = new URL(file.url || file, location.href).pathname;
          if (path.includes('/reading-voice/')) loadedModel = true;
          if (!path.includes('/diction/')) return realFetch(file,init);
          reads.push([path.slice(path.indexOf('/diction/')),new Headers(init.headers).get('Range')]);
          if (window.hold) return new Promise((resolve,reject)=>{
            init.signal.addEventListener('abort',()=>{
              window.stopped=true;
              reject(new DOMException('cancelled','AbortError'));
            });
          });
          if (window.drop) return Promise.resolve(new Response(null,{status:503}));
          return realFetch(file,init);
        };
        if (window.speechSynthesis) window.speechSynthesis.speak = () => clips.push('device');
        window.addEventListener('speech-unavailable',e=>failed.push(e.detail));
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function() {
          const src=this.src;
          this.addEventListener('playing',async()=>{
            if (!src.startsWith('blob:')) return clips.push(src);
            const buffer=await (await realFetch(src)).arrayBuffer();
            const digest=await crypto.subtle.digest('SHA-256',buffer);
            clips.push(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join(''));
          },{once:true});
          return play.call(this);
        };
    """)
    page.goto(base + "#home", wait_until="domcontentloaded")
    page.locator('button[aria-label="搜索"]').click()
    finder = page.locator(".finder")
    finder.get_by_text("日中词典", exact=True).click()

    def word(label):
        finder.locator('input[type="search"]').fill(label)
        btn = finder.get_by_role("button", name="朗读" + label, exact=True).first
        expect(btn).to_be_visible(timeout=12000)
        return btn

    cat = word("猫舌")
    page.evaluate("window.drop=true")
    cat.click()
    page.wait_for_function("failed.length===1")
    assert page.evaluate("clips.length") == 0
    page.evaluate("window.drop=false")
    cat.click()
    page.wait_for_function("clips.length>0")
    packet, clip = cut("ねこじた")
    assert page.evaluate("clips") == [clip], page.evaluate("clips")
    assert page.evaluate("reads") == [packet, packet]
    cat.click()
    page.wait_for_function("clips.length>1")
    assert page.evaluate("reads.length") == 2
    page.evaluate("window.hold=true")
    word("寝言").click()
    page.wait_for_function("reads.length===3")
    page.evaluate("window.hold=false")
    word("熱帯魚").click()
    page.wait_for_function("window.stopped && clips.length>=3")
    second, fish = cut("ねったいぎょ")
    assert page.evaluate("clips") == [clip, clip, fish], page.evaluate("clips")
    assert page.evaluate("reads.slice(-2)") == [cut("ねごと")[0], second]
    word("秋空").click()
    page.wait_for_function("clips.length>=4")
    packet, sky = cut("あきぞら")
    assert page.evaluate("reads.at(-1)") == packet
    assert page.evaluate("clips.at(-1)") == sky, page.evaluate("clips")
    assert page.evaluate("!loadedModel && failed.length===1")
    assert finder.evaluate("d=>d.scrollWidth<=d.clientWidth+1")
    assert not errors, errors
    browser.close()
print(engine, "OK: dictionary FLAC bytes, range, retry, replay, cancel; no device or model")
