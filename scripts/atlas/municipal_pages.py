"""Read only streams containing the named city pages. Retain revision URLs."""
from volumes import index,source,titles,folder,label
from collections import defaultdict
from lxml import etree
import bz2,re,json,sys

pages=folder/'municipal'
pages.mkdir(exist_ok=True)

def blocks():
    mapping=titles()
    entries=defaultdict(dict)
    with bz2.open(index,'rt',encoding='utf8')as reader:
        for line in reader:
            offset,pid,title=line.rstrip('\n').split(':',2)
            if title in mapping:entries[int(offset)][title]=mapping.pop(title)
    assert not mapping,mapping
    return entries

def extract():
    chunks=blocks()
    print(len(chunks),'streams')
    path=source if source.exists()else source.with_suffix('.part')
    store=pages if path==source else folder/'pending'
    store.mkdir(exist_ok=True)
    with path.open('rb') as f:
        size=f.seek(0,2)
        print(size,'available')
        for offset,wanted in chunks.items():
            if offset>=size:break
            if all((store/(k+'.json')).exists()for k in wanted.values()):continue
            f.seek(offset)
            decompressor=bz2.BZ2Decompressor()
            fragments=[]
            while not decompressor.eof and (buf:=f.read(65536)):
                fragments.append(decompressor.decompress(buf))
            if not decompressor.eof:break
            for piece in re.findall(rb'<page>.*?</page>',b''.join(fragments),re.S):
                title=re.search(rb'<title>(.*?)</title>',piece)[1].decode('utf8')
                if title not in wanted:continue
                key=wanted.pop(title)
                page=etree.fromstring(piece)
                assert page.findtext('title')==title
                record={k:page.findtext('revision/'+k) for k in ('id','timestamp','text')}
                record.update(title=title,page=page.findtext('id'),key=key)
                if page.find('redirect')is not None:print('redirect:',key,title)
                (store/(key+'.json')).write_text(json.dumps(record,ensure_ascii=False),'utf8')
            if wanted:print('missing',wanted)
    print(len(list(store.glob('*.json'))),'articles')

if __name__=='__main__':extract()
