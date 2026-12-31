"""Build small, separate word boundary hints. Requires fugashi and unidic-lite."""
from pathlib import Path
import json, re, shutil
import fugashi, unidic_lite

root = Path(__file__).resolve().parents[1]
books = root/'public/books'
out = books/'boundaries'
out.mkdir(parents=True,exist_ok=True)
tagger = fugashi.Tagger()
ruby = re.compile('￹([^￺]+)￺([^￻]+)￻')
step = 24
changes = 0

def width(text):
    return len(text.encode('utf-16-le'))//2

def spans(line):
    global changes
    text = ruby.sub(lambda m: '' if m[2].startswith(('@note:','@kaeriten','@fig:')) else m[1],line)
    i = 0
    result = []
    for w in tagger(text):
        start = text.index(w.surface,i)
        if start > i: result.append(width(text[i:start]))
        i = start + len(w.surface)
        base = w.feature.orthBase
        n = width(w.surface)
        if w.feature.pos1 in ('動詞','形容詞') and base and base != w.surface:
            changes += 1
            result.append([n,base])
        else: result.append(n)
    if i < len(text): result.append(width(text[i:]))
    assert sum(part if isinstance(part,int) else part[0] for part in result) == width(text)
    return result

meta = json.loads((root/'src/data/editions.json').read_bytes())
for name, info in meta.items():
    if not info['chars']:continue
    pages = json.loads((books/(name+'.json')).read_bytes())['pages']
    for i in range(0,len(pages),step):
        group = [[spans(line) for line in page['lines']] for page in pages[i:i+step]]
        dest = out/(name+'-'+str(i//step)+'.json')
        dest.write_text(json.dumps(group,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print(name,len(pages),changes,flush=True)
shutil.copyfile(Path(unidic_lite.DICDIR)/'BSD',out/'UniDic-BSD.txt')
