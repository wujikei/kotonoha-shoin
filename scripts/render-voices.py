"""Render speech locally with VOICEVOX Nemo. Model files remain outside public/."""
import io, json, re, sys, time, wave
import numpy as np

from nemo import engine, query, work

preview = '--check' in sys.argv
jobs = json.loads((work/('plan.json' if preview else 'jobs.json')).read_bytes())
out = work/'rendered'
out.mkdir(exist_ok=True)
cache = work/('plan-kana.json' if preview else 'kana.json')
readings = json.loads(cache.read_bytes()) if cache.exists() else {}
katakana = str.maketrans({i:i+96 for i in range(12353,12439)})
def norm(s):
    return re.sub("[^ァ-ヴー]","",s.translate(katakana)).replace('ヲ','オ')
def generate(job):
    id = job['id']
    if (preview or (out/(id+'.wav')).exists()) and id in readings:
        return False
    q = query(job)
    readings[id] = q.kana
    if not q.accent_phrases: raise ValueError('empty reading')
    if preview:
        return True
    q.speed_scale = job['speed']
    buf = engine.synthesis(q,job['voice'])
    with wave.open(io.BytesIO(buf)) as wf:
        rate = wf.getframerate()
        assert wf.getsampwidth() == 2 and wf.getnchannels() == 1
        samples = np.frombuffer(wf.readframes(wf.getnframes()),dtype='<i2')
    assert np.count_nonzero(abs(samples)>65)>130
    (out/(id+'.wav')).write_bytes(buf)
    return True
start = time.time()
completed = 0
with (work/('plan-audit.tsv' if preview else 'pronunciation.tsv')).open('w',encoding='utf-8') as review:
    for label,job in jobs.items():
        try:
            if generate(job):
                completed += 1
                if completed % (500 if preview else 60) == 0:
                    print(completed, 'tracks', round(time.time()-start,1),'s',flush=True)
                    cache.write_text(json.dumps(readings,ensure_ascii=False),'utf-8')
            actual = readings[job['id']]
            if job['expected'] and norm(job['expected'])!=norm(actual) or len(label)>8:
                print(job['id'],label,job['expected'],actual,sep='\t',file=review)
        except Exception as e:
            print('Failed',label,repr(e),flush=True)
cache.write_text(json.dumps(readings,ensure_ascii=False),'utf-8')
print('Finished', completed, 'new tracks in',round(time.time()-start,1),'s')
