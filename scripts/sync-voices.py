from pathlib import Path
import sys,json,wave,shutil,re,hashlib,io
from hachimi.kana import assemble
from array import array
base=Path('.work/vox')
jobs=json.loads((base/'jobs.json').read_bytes())
dest=Path('public/voices')
dest.mkdir(exist_ok=True)
index=Path('src/data/speech.json')
graded=Path('src/data/extraSpeech')
graded.mkdir(exist_ok=True)
old={}
for path in [index,*graded.glob('*.json')]:
    if path.exists(): old.update(json.loads(path.read_bytes()))
preview='--preview' in sys.argv
keys=old.copy() if preview else {}
files={}
parts_audio={}
missing=[]
for label,item in jobs.items():
    stem=item['id']
    source=base/'rendered'/(stem+'.wav')
    if not source.is_file():
        missing.append(label)
        continue
    if stem not in files:
        assert hashlib.sha256(source.read_bytes()).hexdigest()[:14] == stem, label
        with wave.open(str(source)) as wav:
            assert wav.getparams()[:3]==(1,2,24000) and wav.getnframes()>2000, label
        files[stem]=source
    if 'part' in item:
        book = item.get('story','tebukuro')
        parts_audio.setdefault(book,{}).setdefault(item['part'],[]).append(item)
    else:
        keys[label]=stem
print('usable', len(files), 'pending',len(missing),missing[:5])
if not preview and missing: sys.exit(1)
for stem in set(keys.values()):
    f=files.get(stem)
    if f:
        target=dest/f.name
        if target.is_file():assert target.read_bytes()==f.read_bytes()
        else:
            tmp=target.with_suffix('.writing')
            shutil.copyfile(f,tmp)
            tmp.replace(target)
def write(path,subset):
    data=(json.dumps(subset,ensure_ascii=False,indent=2)+'\n').encode('utf-8')
    if not path.exists() or path.read_bytes()!=data:
        path.write_bytes(data)

def bucket(label):
    value=0
    for char in label:
        value=(value*31+ord(char))&31
    return value

core={}
parts=[{} for _ in range(32)]
for key,stem in keys.items():
    if jobs.get(key,{}).get('core',True):
        core[key]=stem
    else:
        parts[bucket(key)][key]=stem
if not preview:
    tables=assemble(core,dest)
    core.update(tables)
    keys.update(tables)
    for name in ('lessons','reading','scenes'):
        cues_file=base/(name+'Cues.json')
        cues=json.loads(cues_file.read_bytes())
        assert set(cues)<=set(core)
        for label,starts in cues.items():
            end=(files[keys[label]].stat().st_size-44)//48
            timed=[t for t in starts if t>=0]
            assert timed and timed[-1]<end and timed==sorted(set(timed)),label
        (Path('src/data')/cues_file.name).write_bytes(cues_file.read_bytes())
write(index,core)
for n,part in enumerate(parts):
    write(graded/f'{n}.json',part)
print('core',len(core),'extra',len(keys)-len(core))

# Cut on the original phoneme boundaries. Separate assets also work where Web Audio is unavailable.
stems=set()
if not preview:
    cues=json.loads(Path('src/data/lessonsCues.json').read_bytes())
    lessons=json.loads((base/'cues.json').read_bytes())['lessons']
    waves={}
    for text in sorted(k for k,item in jobs.items() if item.get('recording')):
        with wave.open(str(files[keys[text]]),'rb') as sample:
            assert sample.getsampwidth()==2 and sample.getnchannels()==1
            count=sample.getnframes()
            pcm=array('h',sample.readframes(count))
            if sys.byteorder!='little':pcm.byteswap()
            bars=[]
            for i in range(100):
                block=pcm[i*count//100:(i+1)*count//100]
                bars.append((sum(v*v for v in block)/len(block))**.5)
            peak=max(bars)
            waves[text]=[round(count*1000/sample.getframerate()),*[round(b*255/peak) for b in bars]]
    rows=[json.dumps(k,ensure_ascii=False)+': '+json.dumps(v,separators=(',',':')) for k,v in waves.items()]
    Path('src/data/sampleWaves.json').write_text('{\n  '+',\n  '.join(rows)+'\n}\n','utf8',newline='\n')
    phrases={}
    for label,units in lessons[15:]:
        bounds=cues[label]
        assert len(units)==len(bounds)
        clips=[]
        with wave.open(str(files[keys[label]]),'rb') as source:
            params=source.getparams()
            assert params.sampwidth==2 and params.nchannels==1
            frames=[round(t*params.framerate/1000) for t in bounds]+[params.nframes]
            for first,last in zip(frames,frames[1:]):
                source.setpos(first)
                pcm=array('h',source.readframes(last-first))
                if sys.byteorder!='little':pcm.byteswap()
                fade=round(params.framerate*.003)
                assert len(pcm)>2*fade
                for j in range(fade):
                    pcm[j]=round(pcm[j]*j/fade)
                    pcm[-1-j]=round(pcm[-1-j]*j/fade)
                if sys.byteorder!='little':pcm.byteswap()
                buf=io.BytesIO()
                with wave.open(buf,'wb') as sound:
                    sound.setparams(params)
                    sound.writeframes(pcm.tobytes())
                raw=buf.getvalue()
                stem=hashlib.sha256(raw).hexdigest()[:14]
                path=dest/(stem+'.wav')
                if path.exists():assert path.read_bytes()==raw
                else:path.write_bytes(raw)
                clips.append(stem)
                stems.add(stem)
        phrases[label]=clips
    write(Path('src/data/lessonClips.json'),phrases)
    print('lesson excerpts',len(stems))
    for book, chapters in parts_audio.items():
        tracks=[]
        for part,readings in sorted(chapters.items()):
            assert part==len(tracks)
            pcm=bytearray()
            starts=[]
            for i,item in enumerate(readings):
                with wave.open(str(files[item['id']]),'rb') as wav:
                    assert (wav.getnchannels(),wav.getsampwidth(),wav.getframerate())==(1,2,24000)
                    if i:
                        tail=readings[i-1]['text'].rstrip()
                        pause=220 if tail.endswith(('。','？','！')) else 90 if item['role']!=readings[i-1]['role'] else 35
                        pcm.extend(bytes(pause*48))
                    starts.append(round(len(pcm)/48))
                    pcm.extend(wav.readframes(wav.getnframes()))
            data=io.BytesIO()
            with wave.open(data,'wb') as wav:
                wav.setparams((1,2,24000,0,'NONE','not compressed'))
                wav.writeframes(pcm)
            body=data.getvalue()
            stem=hashlib.sha256(body).hexdigest()[:14]
            f=dest/(stem+'.wav')
            if f.exists():assert f.read_bytes()==body
            else:f.write_bytes(body)
            stems.add(stem)
            tracks.append({'voice':stem,'starts':starts,'length':round(len(pcm)/48)})
        index = 'lanternAudio.json' if book=='tebukuro' else book+'Audio.json'
        write(Path('src/data') / index,tracks)
        print('read-along',book,len(tracks),'tracks',sum(row['length']for row in tracks),'ms')
if not preview:
    obsolete={p.stem for p in dest.glob('*.wav')}-set(keys.values())-stems
    retired=base/'retired'
    if obsolete:retired.mkdir(exist_ok=True)
    for stem in obsolete:
        if not re.fullmatch('[0-9a-f]{10}|[0-9a-f]{14}',stem): continue
        source=dest/(stem+'.wav')
        previous=retired/source.name
        if previous.exists() and previous.read_bytes()!=source.read_bytes():raise ValueError(stem)
        shutil.move(source,previous)
print(len(keys),sum(p.stat().st_size for p in files.values())//1000,'kB')
