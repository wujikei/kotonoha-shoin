from pathlib import Path
import sys,json,wave,shutil,re
base=Path('.work/vox')
jobs=json.loads((base/'jobs.json').read_bytes())
dest=Path('public/voices')
dest.mkdir(exist_ok=True)
index=Path('src/data/speech.json')
graded=Path('src/data/extraSpeech.json')
old={}
for path in [index,graded]:
    if path.exists(): old.update(json.loads(path.read_bytes()))
preview='--preview' in sys.argv
keys=old.copy() if preview else {}
files={}
missing=[]
for label,item in jobs.items():
    stem=item['id']
    source=base/'rendered'/(stem+'.wav')
    if not source.is_file():
        missing.append(label)
        continue
    if stem not in files:
        with wave.open(str(source)) as wav:
            assert wav.getnchannels()==1 and wav.getframerate()>15000 and wav.getnframes()>2000, label
        files[stem]=source
    keys[label]=stem
print('usable', len(files), 'pending',len(missing),missing[:5])
if not preview and missing: sys.exit(1)
for f in files.values():
    if not (dest/f.name).exists():shutil.copyfile(f,dest/f.name)
for main,path in [(True,index),(False,graded)]:
    subset={k:v for k,v in keys.items() if jobs.get(k,{}).get('core',True)==main}
    path.write_text(json.dumps(subset,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(path,len(subset))
if not preview:
    obsolete={p.stem for p in dest.glob('*.wav')}-set(keys.values())
    for stem in obsolete:
        if re.fullmatch('[0-9a-f]{10}|[0-9a-f]{14}',stem): (dest/(stem+'.wav')).unlink(missing_ok=True)
print(len(keys),sum(p.stat().st_size for p in files.values())//1000,'kB')
