"""Compare VOICEVOX's phonemes to the supplied reading, before generating the WAV set."""
from pathlib import Path
import json, re, sys

work = Path('.work/vox')
plan = '' if '--final' in sys.argv else 'plan-'
jobs = json.loads((work / ('jobs.json' if not plan else 'plan.json')).read_bytes())
kana = json.loads((work / (plan+'kana.json')).read_bytes())
fixes = Path('scripts/pronunciations.json')
manual = json.loads(fixes.read_bytes())
kata = str.maketrans({i:i+96 for i in range(12353,12439)})
def norm(s):
    s = re.sub('[^ァ-ヴー]','',s.translate(kata)).replace('ヲ','オ').replace('ヅ','ズ').replace('ヂ','ジ')
    s = re.sub('([ケゲセゼテデネヘベペメレエェ])[イエ]','\\1ー',s)
    s = re.sub(r'([コゴソゾトドノホボポモロヨオョォ])オ[ウオ]',r'\1ーー',s)
    s = re.sub('([コゴソゾトドノホボポモロヨオョォ])[ウオ]','\\1ー',s)
    for group in ('アカガサザタダナハバパマヤラワャァ','イキギシジチニヒビピミリィ','ウクグスズツヌフブプムユルュゥ'):
        s = re.sub('(['+group+'])'+group[0],'\\1ー',s)
    return s

words, lines = {}, {}
for t,d in jobs.items():
    actual = kana.get(d['id']) or ''
    if not d['expected'] and actual:
        continue
    full = norm(d['expected'])
    a = norm(actual)
    variations = {('ハ','ワ'),('ヘ','エ'),('イ','ユ'),('ウ','ー'),('オ','ー'),('ー','オ')}
    if actual and (a == full or (len(a)==len(full) and all(x==y or (x,y) in variations for x,y in zip(full,a)))):
        continue
    dest = words if re.fullmatch(r'[ぁ-ゖァ-ヴー・（） \[\]()]+', t) and d['expected']==t else lines
    dest[t]=(d['text'],d['expected'],actual)
print(len(words),'word discrepancies,',len(lines),'lines to review,',len(jobs),'labels')
if '--fix' in sys.argv:
    for label in words:
        if label not in manual:
            manual[label] = re.sub(r'[\]\[）)]','',re.sub('[（(・]','、',label.translate(kata)))
    fixes.write_text(json.dumps(manual,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
else:
    for k,row in words.items():print(k,*row)
import difflib
for k,row in lines.items():
    a,b = norm(row[1]),norm(row[2])
    diff = difflib.SequenceMatcher(None,a,b,autojunk=False)
    print(k[:12],', '.join(f'{a[max(0,i-2):i]}[{a[i:j]}>{b[x:y]}]{a[j:j+2]}' for o,i,j,x,y in diff.get_opcodes() if o!='equal'))
