"""Download the Agency for Cultural Affairs public CSV indexes using the normal search form."""
import sys
from pathlib import Path
import csv
from playwright.sync_api import sync_playwright
import time
src=Path('.work/atlas')
def export(types):
    with sync_playwright() as p:
        driver=p.chromium.launch(executable_path=p.chromium.executable_path)
        page=driver.new_page(accept_downloads=True)
        page.set_default_timeout(75000)
        page.on('dialog',lambda d: (print('message',d.message[:120],flush=True),d.accept()))
        with open(src/'prefectures.csv',encoding='utf-8-sig')as f:prefectures=[r['pref'] for r in csv.DictReader(f)]
        requests=[(t,p) for t in types for p in (prefectures if t in ['401','102','101'] else [''])]
        for category,pref in requests:
            suffix=f'-{prefectures.index(pref)+1:02d}' if pref else ''
            target=src/f'bunka-{category}{suffix}.csv'
            if target.is_file():continue
            page.goto('https://kunishitei.bunka.go.jp/bsys/searchlist',wait_until='domcontentloaded')
            option=page.locator('select[name="register_sub_id"]').first
            print('department',category,pref)
            if not option.is_visible():page.get_by_text('検索を開く',exact=True).first.click()
            option.select_option(category)
            if pref:page.locator('form[name="search1"] select[name="seat_pref"]').first.select_option(pref)
            with page.expect_navigation(wait_until='domcontentloaded'):
                page.locator('form[name="search1"] input[type=submit]').first.click()
            if not page.locator('a[href*="/heritage/detail/"]').count():
                print('empty',category,pref)
                continue
            with page.expect_download() as dl:
                page.locator('form[action="/utile/csv-list"] input[type=submit]').first.click()
            dl.value.save_as(target)
            print('received',category,pref,target.stat().st_size)
            time.sleep(2)
        driver.close()
if __name__=='__main__':export(sys.argv[1:] or ['302','322','312','103','412','901','301','311','411','401','102','101'])
