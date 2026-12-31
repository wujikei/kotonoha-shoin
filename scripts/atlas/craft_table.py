"""Extract the official prefectural craft table from the printed grid, not PDF stream order."""
from pathlib import Path
import json, csv, pymupdf, re

base=Path('.work/atlas')
with (base/'prefectures.csv').open(encoding='utf-8-sig') as f:
    codes={r['prefshort']:r['pid'].zfill(2) for r in csv.DictReader(f)}
with pymupdf.open(base/'crafts.pdf') as pdf:
    rows=sorted(pdf[0].get_text('words'),key=lambda t:(round(t[1]),t[0]))
fields=[t[4]for t in rows if 140<t[0] and 74<t[1]<780]
items=' '.join(fields).split()
crafts={}
for x,y,_,_,name,*_ in rows:
    if not (65<x<95 and name in codes):continue
    n=next(int(re.match('[0-9]+',t[4])[0]) for t in rows if 98<t[0]<137 and abs(t[1]-y)<2)
    crafts[codes[name]]=items[:n]
    del items[:n]
print('prefectures',len(crafts),'left over',items)
assert len(crafts)==47 and not items and len(set(x for v in crafts.values() for x in v))==247
assert crafts['13'][-1]=='東京手彫り印章' and crafts['47'][-1]=='三線'
(base/'craft-table.json').write_text(json.dumps(crafts,ensure_ascii=False,indent=2),encoding='utf-8')
