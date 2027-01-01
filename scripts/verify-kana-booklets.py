"""Exercise the mobile chart and compare each played clip with its original PCM."""
import base64
import hashlib
import json
import os
import statistics
import subprocess
import wave
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright


url = os.getenv("KOTO_URL", "https://wujikei.github.io/")
mock = os.getenv("KOTO_BOOKLETS")
keys = json.loads(Path("src/data/speech.json").read_bytes())
width = int(os.getenv("KOTO_WIDTH", "390"))

with sync_playwright() as p:
    engine = getattr(p, os.getenv("KOTO_ENGINE", "chromium"))
    browser = engine.launch(executable_path=os.getenv("KOTO_BINARY", engine.executable_path))
    page = browser.new_page(viewport={"width": width, "height": 828}, reduced_motion="reduce")
    if mock:
        page.add_init_script("Object.defineProperty(window,'origin',{value:'https://wujikei.github.io'});")
        page.route("**/voices/*.zip", lambda r: r.fulfill(
            path=Path(mock, Path(urlparse(r.request.url).path).name), content_type="application/zip"))
    requests, errors, durations, verified = [], [], [], set()
    page.on("request", lambda r: requests.append(r.url))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""
        const make = URL.createObjectURL;
        URL.createObjectURL = function(data) { window.lastClip = data; return make.call(URL,data); };
        const play = HTMLMediaElement.prototype.play;
        window.results = [];
        HTMLMediaElement.prototype.play = function() {
          const start = performance.now();
          this.addEventListener("playing", () => results.push([this.src, performance.now()-start]), {once:true});
          return play.call(this);
        };
    """)
    page.set_default_timeout(20000)
    page.goto(url + "#kana", wait_until="domcontentloaded", timeout=60000)
    for label, n in [("清音", 46), ("浊音和半浊音", 25), ("拗音", 33)]:
        if n == 25:
            page.get_by_text("浊音与拗音", exact=True).click()
        if n != 46:
            page.get_by_role("button", name=label, exact=True).click()
        table = page.locator(".kana-grid button" if n == 46 else ".variant-grid button")
        expect(table).to_have_count(n)
        title = "濁音" if n == 25 else label
        page.wait_for_function(
            "path => performance.getEntriesByType('resource').some(r=>r.name.endsWith(path) && r.responseEnd)",
            arg="/voices/" + keys["五十音・" + title] + ".zip", timeout=60000)
        page.wait_for_load_state("networkidle", timeout=60000)
        for i in range(n):
            cell = table.nth(i)
            letter = cell.locator("b").inner_text()
            cell.click()
            page.wait_for_function("n=>results.length>n", arg=len(durations))
            src, duration = page.evaluate("results.at(-1)")
            assert src.startswith("blob:"), (letter, src)
            expect(cell).to_be_visible()
            expect(cell).to_have_attribute("aria-pressed", "true")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            data = page.evaluate("""async () => {
              const bytes = new Uint8Array(await lastClip.arrayBuffer());
              return btoa(String.fromCharCode(...bytes));
            }""")
            raw = base64.b64decode(data)
            assert raw[:4] == b"fLaC"
            pcm = subprocess.check_output(["ffmpeg","-loglevel","error","-i","pipe:0","-f","s16le","pipe:1"], input=raw)
            with wave.open("public/voices/" + keys[letter] + ".wav") as master:
                assert master.getframerate() == 24000 and master.readframes(master.getnframes()) == pcm, letter
            durations.append(duration)
            verified.add(hashlib.sha256(pcm).digest())
        print(label, len(durations), "verified", flush=True)
        if n == 46:
            desk = page.locator(".kana-index-toggle")
            expect(desk).to_contain_text("ん")
            desk.click()
            expect(table.first).to_be_hidden()
            expect(page.locator(".read-letter b")).to_have_text("ん")
            desk.click()
            expect(table.first).to_be_visible()
    voices = [r for r in requests if "/voices/" in r]
    assert len(voices) == 3 and all(r.endswith(".zip") for r in voices), voices
    assert not errors, errors
    assert len(durations) == 104 and len(verified) == 101
    print("104 cells, 3 HTTP audio requests. Median play to playing:", round(statistics.median(durations), 1), "ms")
    browser.close()
