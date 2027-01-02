"""Exercise every phrase at phone width, including pages with notes and compound ruby."""
import argparse
import json
import os
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def plain(text):
    return re.sub("￹([^￺]+)￺[^￻]+￻", r"\1", text)


def verify(browser, book, vertical, tracks, limit):
    pages = json.loads(Path(f"public/books/{book}.json").read_bytes())["pages"]
    page = browser.new_page(viewport={"width": 360, "height": 760}, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""
        const play=HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play=function(){window.player=this;return play.call(this)};
        window.plain=e=>{
            if(!e)return null;
            const t=e.cloneNode(true);
            t.querySelectorAll('rt').forEach(a=>a.remove());
            return t.textContent;
        };
    """)

    def button(label):
        return page.get_by_role("button", name=label, exact=True)

    url = os.getenv("KOTO_URL", "http://127.0.0.1:4173/")
    page.goto(url + "#reading/book/" + book, wait_until="domcontentloaded", timeout=60000)
    button("从本页连听").wait_for()
    if vertical:
        button("阅读设置").click()
        button("竖排").click()
        page.keyboard.press("Escape")
        page.locator(".tategaki-book").wait_for()
    page.evaluate("document.fonts.ready")
    button("从本页连听").click()
    slider = page.get_by_role("slider", name="本页朗读进度")
    verified = 0
    for n, (track, leaf) in enumerate(zip(tracks, pages, strict=True)):
        page.wait_for_function("""id=>window.player?.src.endsWith(id+'.flac') &&
            !player.paused && player.currentTime>.07""", arg=track["voice"])
        button("暂停朗读").click()
        button("继续朗读").wait_for()
        expect(slider).to_have_count(1)
        expect(slider).to_have_attribute("max", str(track["length"]))
        assert page.locator(".original-lines p").evaluate_all("items=>items.map(plain)") == [
            plain(line) for line in leaf["lines"]
        ], (book, n)
        cues = track["phrases"]
        for j, (ms, line, start) in enumerate(cues):
            raw = leaf["lines"][line].encode("utf-16-le")
            stop = cues[j+1][2] if j+1 < len(cues) and cues[j+1][1] == line else len(raw)//2
            expected = plain(raw[start*2:stop*2].decode("utf-16-le")).rstrip()
            page.evaluate("""at=>new Promise(resolve=>{
                player.addEventListener('seeked',()=>resolve(),{once:true});
                player.currentTime=at;
            })""", (ms+80)/1000)
            page.wait_for_function("s=>plain(document.querySelector('.reading-phrase'))===s", arg=expected)
            visible = page.evaluate("""()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
                const rect=s=>document.querySelector(s).getBoundingClientRect();
                const a=rect('.reading-phrase'), b=rect('.original-lines');
                r(a.top>=rect('.read-bar').bottom-2 && a.bottom<=rect('.page-turn').top+2 &&
                  a.left>=Math.max(b.left,0)-2 && a.right<=Math.min(b.right,innerWidth)+2 &&
                  document.documentElement.scrollWidth<=innerWidth+1);
            })))""")
            assert visible, (book, vertical, n, j, expected)
            verified += 1
        if limit == n+1 and limit < len(tracks):
            button("停止朗读").click()
            break
        slider.press("End")
        button("继续朗读").click()
    expect(page.locator(".recital-controls")).to_have_count(0)
    assert page.evaluate("player.paused && !player.error") and not errors, errors
    print(book, "vertical" if vertical else "horizontal", verified, "phrases OK", flush=True)
    page.close()


if __name__ == "__main__":
    catalog = json.loads(Path("src/data/recitals.json").read_bytes())
    parser = argparse.ArgumentParser()
    parser.add_argument("books", nargs="+", choices=sorted(catalog))
    parser.add_argument("--vertical", action="store_true")
    parser.add_argument("--limit", type=int)
    args = parser.parse_args()
    with sync_playwright() as pw:
        engine = getattr(pw, os.getenv("KOTO_ENGINE", "chromium"))
        browser = engine.launch(executable_path=os.getenv("KOTO_BINARY", engine.executable_path))
        for book in args.books:
            verify(browser, book, args.vertical, catalog[book]["pages"], args.limit)
        browser.close()
