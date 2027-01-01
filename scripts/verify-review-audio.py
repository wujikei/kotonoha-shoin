"""Exercise spoken saved cards on a fresh profile, including excerpts and private text."""

import json
import os
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base = os.getenv("KOTO_URL", "http://127.0.0.1:4173/")
key = "kotonoha_atelier_profile_v1"
text = Path("content/tebukuro.txt").read_text("utf8").splitlines()
quote = re.sub(
    r"\[[^\]]+\]", "", next(t for t in text if "どっさり" in t and t.startswith("叙 "))[2:].split(" | ")[0]
)
track = json.loads(Path("src/data/lanternAudio.json").read_bytes())[0]
voices = json.loads(Path("src/data/speech.json").read_bytes())


def term(word, reading, example=""):
    return dict(word=word, reading=reading, meaning="词本测试", example=example, translation="")


words = {
    "story-tebukuro-0-1": term("どっさり", "どっさり", quote),
    "travel-sample": term(
        "袋は大丈夫です。温めていただけますか？", "ふくろわだいじょうぶです。あたためていただけますか？"
    ),
    "read-pun": term("鶴", "つる", "鶴が一羽います。"),
    "read-spring": term("春は", "はるは"),
    "private-sample": term("空", "そら", "夕暮れ。これはわたしだけの文です。"),
}
card = dict(
    due=3000,
    stability=2,
    difficulty=4,
    elapsedDays=1,
    scheduledDays=2,
    reps=4,
    lapses=0,
    state=2,
    lastReview=1000,
)
profile = dict(
    kanaMastered=[], stampedDates=[], fsrsCards={k: dict(card, cardId=k) for k in words}, savedWords=words
)
with sync_playwright() as playwright:
    engine = getattr(playwright, os.getenv("KOTO_ENGINE", "chromium"))
    browser = engine.launch(executable_path=engine.executable_path)
    page = browser.new_page(viewport={"width": 360, "height": 800})
    requests, errors = [], []
    page.on("request", lambda r: requests.append(r.url))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script(
        "localStorage.setItem('%s',JSON.stringify(%s));" % (key, json.dumps(profile))
        + """
      window.played=[];
      const nativePlay=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(...args){
        this.addEventListener('playing',()=>played.push([this.src,this.currentTime]),{once:true});
        return nativePlay.apply(this,args);
      }
      if (window.speechSynthesis) speechSynthesis.speak=()=>played.push(['device']);
      addEventListener('speech-unavailable',()=>played.push(['missing']));
    """
    )
    expect.set_options(timeout=20000)

    def listen(label, stem):
        n = page.evaluate("played.length")
        page.get_by_role("button", name=label, exact=True).click()
        page.wait_for_function("n=>played.length>n", arg=n)
        src, *times = page.evaluate("played.at(-1)")
        assert "/" + stem + "." in src, (label, stem, src)
        return times[0]

    for i, (item, word) in enumerate(words.items()):
        page.goto(base + "?review_sample=" + str(i) + "#fsrs/" + item, wait_until="domcontentloaded")
        expect(page.locator(".recall-head h2")).to_have_text(word["word"])
        reading = (
            word["word"]
            if item.startswith("travel-")
            else "はるわ"
            if item == "read-spring"
            else word["reading"]
        )
        listen("听读音", voices[reading])
        if not word["example"]:
            continue
        page.get_by_role("button", name="查看答案").click()
        if item.startswith("story-"):
            start = listen("听例句", track["voice"])
            assert any(abs(s - start * 1000) < 400 for s in track["starts"][1:]), start
        elif item == "private-sample":
            page.get_by_role("button", name="听例句").click()
            expect(page.get_by_role("button", name="制作例句语音包")).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.get_by_role("button", name="关闭", exact=True).click()
        else:
            listen("听例句", voices[word["example"]])
        assert all(src not in ("device", "missing") for src, *_ in page.evaluate("played"))
    assert not [r for r in requests if "/reading-voice/" in r or "page-recordings" in r]
    assert not errors, errors
    browser.close()
print("OK: saved travel and reading cards, story cut, custom example choice; no automatic voice engine")
