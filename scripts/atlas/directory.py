import csv,json,sys,time,re
from urllib.parse import urljoin
from lxml import html
from sources import stash, get, files

def doc(k):
    return html.fromstring((stash/k).read_bytes(),parser=html.HTMLParser(encoding='utf-8'))

def entries(src,pattern):
    urls={}
    for link in doc(src).xpath('//a[@href]'):
        url=urljoin(files[src],link.get('href'))
        if re.search(pattern,url):urls[url]=''.join(link.itertext()).strip()
    return urls

def download():
    get(('occupations.html',files['occupations.html']))
    groups = [
        ('birth.html','birth','/portrait/birthplace/[^/?#]+$'),
        ('food.html','food','/search_menu/area/(?!index)[a-zA-Z_]+.html$'),
        ('occupations.html','occupations','/portrait/category/[^/?#]+$'),
    ]
    for file,key,pat in groups:
        listing=entries(file,pat)
        print(key,len(listing),list(listing.items())[:2],flush=True)
        (stash/(key+'-index.json')).write_text(json.dumps(list(listing.items()),ensure_ascii=False,indent=2),'utf8')
        for i,url in enumerate(listing):
            name=f'{key}/{i+1:02d}.html'
            if (stash/name).exists():continue
            get((name,url))
            time.sleep(2)
if __name__=='__main__':download()
