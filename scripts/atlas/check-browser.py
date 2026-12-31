"""Try independent browser navigation when source validation fails."""
import json,asyncio,re
from pathlib import Path
from playwright.async_api import async_playwright

folder=Path('.work/atlas')
trials=json.loads((folder/'broken-links.json').read_bytes())
cache=folder/'source-audit.jsonl'
async def run():
    hosts=asyncio.Semaphore(4)
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path=p.chromium.executable_path)
        async def test(row):
            entry,url,code,_=row
            if code is None:return
            async with hosts:
                page=await browser.new_page()
                try:
                    response=await page.goto(url,wait_until='domcontentloaded',timeout=21000)
                    title=(await page.title()).strip()[:130]
                    if response.status==200 and title and not re.search('error|not found|forbidden|access denied|404|403|request rejected|ページが見つかりません|ページが存在しません|お探しのページ|just a moment',title,re.I):
                        with cache.open('a',encoding='utf8')as f:
                            print(json.dumps([url,200,'browser '+title,[entry]],ensure_ascii=False),file=f)
                        print(entry,'OK',title[:22])
                    else:print(entry,response.status,title[:46])
                except Exception as e:print(entry,str(e)[:64])
                finally:await page.close()
        await asyncio.gather(*(test(row)for row in trials))
        await browser.close()
asyncio.run(run())
