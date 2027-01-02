"""Serve a Pages build with real, ignored and damaged Range replies, without internet access."""
import os
import re
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright


base = os.getenv("KOTO_URL", "http://127.0.0.1:4173/")


def exercise(kind):
    page = browser.new_page(viewport={"width":372,"height":785}, locale="zh-CN")
    seen = []
    fallback = []
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    if kind=="legacy":
        page.add_init_script("Object.defineProperty(window,'DecompressionStream',{value:undefined});")

    def serve(route):
        request = route.request
        path = urlparse(request.url).path
        rng = request.headers.get("range")
        if path.startswith("/wujikei/kotonoha-shoin/") and "/public/" in path:
            name = path.split("/public/",1)[-1]
            root = Path("public").resolve()
            file = (root/name).resolve()
            assert file.is_relative_to(root)
            data = file.read_bytes()
            headers = {"Access-Control-Allow-Origin":"*","Content-Type":"application/json"}
            if rng:
                match = re.fullmatch(r"bytes=(\d+)-(\d+)",rng)
                assert match
                start,end = map(int,match.groups())
                headers["Content-Range"]=f"bytes {start}-{end}/{len(data)}"
                data=data[start:end+1]
            fallback.append((name,len(data),rng))
            route.fulfill(status=206 if rng else 200,headers=headers,body=data)
        elif path=="/books/sangoku.idx":
            seen.append(rng)
            if kind=="broken" and rng:
                route.fulfill(status=206,body=b"short read")
            elif kind=="all" and rng:
                response=route.fetch(headers={**request.headers,"range":""})
                assert response.status==200, response.status
                route.fulfill(response=response)
            else:
                route.continue_()
        else:
            route.continue_()

    page.route("**/*",serve)
    page.goto(base+"#reading/book/sangoku/1900",wait_until="domcontentloaded")
    assert page.locator('meta[name="shoin-index"]').count(), "Use a KOTO_PAGES build"
    expect(page.locator(".leaf-top")).to_contain_text("図南")
    expect(page.locator(".original-lines p").first).to_be_visible()
    if kind=="legacy":
        assert not seen
    else:
        assert len(seen)==1 and seen[0].startswith("bytes="),seen
    if kind in ("broken","legacy"):
        assert any(n=="books/sangoku.json" and size<100000 and h for n,size,h in fallback),fallback
    else:
        assert not fallback,fallback
    page.get_by_label("书内搜索",exact=True).first.click()
    page.get_by_label("搜索全书").fill("三国は、晋一国")
    page.locator(".matches button").first.click()
    expect(page.locator(".original-lines mark").first).to_be_visible()
    if kind=="all":
        assert len(seen)==1,seen
    if kind=="range":
        assert len(seen)==2 and seen[-1] is None,seen
    assert not errors, errors
    print(kind,"OK",seen[:3],len(fallback),"fallback requests",flush=True)
    page.close()


with sync_playwright() as pw:
    engine = getattr(pw,os.getenv("KOTO_ENGINE","chromium"))
    browser = engine.launch(executable_path=os.getenv("KOTO_BINARY",engine.executable_path))
    for label in ("range","all","broken","legacy"):
        exercise(label)
    browser.close()
