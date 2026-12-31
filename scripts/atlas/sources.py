from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from zipfile import ZipFile
import requests, time, sys

stash=Path('.work/atlas')
stash.mkdir(parents=True, exist_ok=True)
mlit='https://nlftp.mlit.go.jp/ksj/gml/'
files={
    'jmnedict.zip':'https://github.com/scriptin/jmdict-simplified/releases/download/3.6.2%2B20261228215504/jmnedict-all-3.6.2%2B20261228215504.json.zip',
    'peaks3d.html':'https://maps.gsi.go.jp/3d/mountain/mountain.html',
    'stat.html':'https://www.e-stat.go.jp/stat-search/files?layout=datalist&lid=000001484933',
    **{f'stat-{c}.xlsx':f'https://www.e-stat.go.jp/stat-search/file-download?statInfId=00004046{3584+i}&fileKind=0' for i,c in enumerate('ABCDEFG') if c in 'ABCG'},
    'municipal.zip':mlit+'data/N03/N03-2026/N03-20260101_GML.zip',
    'rail-index.html':mlit+'datalist/KsjTmplt-N02-2025.html',
    'cities.csv':'https://code4fukui.github.io/localgovjp/localgovjp-utf8.csv',
    'prefectures.csv':'https://code4fukui.github.io/localgovjp/prefjp-utf8.csv',
    'cities.md':'https://raw.githubusercontent.com/code4fukui/localgovjp/master/README.ja.md',
    'cityhistory.html':'https://geoshape.ex.nii.ac.jp/city/',
    'data.html':'https://geoshape.ex.nii.ac.jp/city/dataset/',
    'railway.zip':mlit+'data/N02/N02-25/N02-25_GML.zip',
    'history.csv':'https://geoshape.ex.nii.ac.jp/city/dataset/geoshape_city_id.csv',
    'history-ids.csv':'https://geoshape.ex.nii.ac.jp/city/dataset/code_gci.csv',
    'history-files.csv':'https://geoshape.ex.nii.ac.jp/city/dataset/json-list.csv',
    'find47.csv':'https://raw.githubusercontent.com/code4fukui/find47/main/find47images.csv',
    'landscapes.zip':'https://codeload.github.com/code4fukui/find47/zip/refs/heads/main',
    'find47.js':'https://raw.githubusercontent.com/code4fukui/find47/main/downloadPhoto.js',
    'countries.zip':'https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_admin_0_countries.zip',
    'lakes-jp.zip':mlit+'data/W09/W09-05/W09-05_GML.zip',
    'lakes.zip':'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_lakes.zip',
    'rivers.zip':'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_rivers_lake_centerlines.zip',
    'nrct.csv':'https://geoshape.ex.nii.ac.jp/nrct/dataset/nrct-20261118.csv',
    'nrct-poi.csv':'https://geoshape.ex.nii.ac.jp/nrct-poi/dataset/nrct-poi-20261118.csv',
    'birth.html':'https://www.ndl.go.jp/portrait/birthplace/',
    'occupations.html':'https://www.ndl.go.jp/portrait/category/',
    'nrct.html':'https://geoshape.ex.nii.ac.jp/nrct/',
    'nrct-poi.html':'https://geoshape.ex.nii.ac.jp/nrct-poi/',
    'anime-list.html':'https://animetourism88.com/88navi/',
    'crafts.pdf':'https://kyokai.kougeihin.jp/wp/wp-content/uploads/2026/10/shitei-area_20261022.pdf',
    'anime.html':'https://animetourism88.com/animespot88/',
    'anime-2026.html':'https://animetourism88.com/topic/%E3%80%8E%E8%A8%AA%E3%82%8C%E3%81%A6%E3%81%BF%E3%81%9F%E3%81%84%E6%97%A5%E6%9C%AC%E3%81%AE%E3%82%A2%E3%83%8B%E3%83%A1%E8%81%96%E5%9C%B0-88%E3%80%8F2026%E5%B9%B4%E7%89%88-%E9%81%B8%E5%AE%9A%E3%81%AB/',
    'craft.html':'https://kougeihin.jp/craft/',
    'production.html':'https://kyokai.kougeihin.jp/traditional-crafts/',
    'bunka.html':'https://kunishitei.bunka.go.jp/bsys/searchlist',
    'bunka-info.html':'https://kunishitei.bunka.go.jp/bsys/about',
    'food.html':'https://www.maff.go.jp/j/keikaku/syokubunka/k_ryouri/search_menu/area/index.html',
    'portrait.html':'https://www.ndl.go.jp/portrait/indexes',
    'culture-tourism.html':'https://www.japan.travel/en/destinations/',
    'parks.html':'https://www.env.go.jp/park/parks/',
    'japan-heritage.html':'https://japan-heritage.bunka.go.jp/ja/stories/',
    'raw-attribution.md':'https://raw.githubusercontent.com/tilezen/joerd/master/docs/attribution.md',
}
def valid(f):
    if not f.is_file() or f.stat().st_size < 32:return False
    if f.suffix=='.zip':
        try:
            with ZipFile(f) as z:return bool(z.namelist())
        except Exception:return False
    if f.suffix=='.png':
        with f.open('rb') as stream:return stream.read(8)==b'\x89PNG\r\n\x1a\n'
    return True
def get(pair):
    name,url=pair
    f=stash/name
    f.parent.mkdir(exist_ok=True,parents=True)
    if valid(f):return f
    part=f.with_name(f.stem+'.partial'+f.suffix)
    if part.exists() and valid(part) and f.suffix=='.zip':part.replace(f);return f
    last=None
    for i in range(4):
        try:
            size=part.stat().st_size if part.exists() and f.suffix=='.zip' else 0
            headers={'User-Agent':'KotonohaAtelier/1.0 (offline educational map; data preparation)'}
            if size:headers['Range']=f'bytes={size}-'
            with requests.get(url,headers=headers,timeout=(16,100),stream=True) as r:
                if r.status_code in (403,404,410): print('unavailable',r.status_code,name);return
                if r.status_code==429:
                    time.sleep(max(20,int(r.headers.get('Retry-After','40'))))
                    continue
                r.raise_for_status()
                with part.open('ab' if r.status_code==206 else 'wb') as out:
                    for buf in r.iter_content(1024*512):
                        out.write(buf)
            if not valid(part):
                if part.stat().st_size<4096: part.unlink(missing_ok=True)
                raise ValueError('Invalid file')
            part.replace(f)
            return f
        except Exception as e:
            last=e
            time.sleep(1+i*2)
    print('failed',name,str(last)[:130])
def pull(items,threads=3,period=1):
    with ThreadPoolExecutor(threads) as pool:
        for i,result in enumerate(pool.map(get,items.items())):
            if result and (i+1)%period==0:print(i+1,len(items),result.name,result.stat().st_size,flush=True)
if __name__=='__main__':
    pull({k:files[k] for k in sys.argv[1:]} if sys.argv[1:] else files)
