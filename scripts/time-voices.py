"""Match learning units to VOICEVOX's own phoneme timings, not equal-width text bins."""
import json, re, sys
from pathlib import Path
from nemo import work, query

jobs = json.loads((work/('plan.json' if '--plan' in sys.argv else 'jobs.json')).read_bytes())
cues = json.loads((work/'cues.json').read_bytes())
kana = str.maketrans({i:i+96 for i in range(12353,12439)})

def align(job, units):
    q = query(job)
    starts = []
    now = q.pre_phoneme_length
    for phrase in q.accent_phrases:
        for mora in phrase.moras:
            starts.append(now)
            now += (mora.consonant_length or 0) + mora.vowel_length
        if phrase.pause_mora:
            now += phrase.pause_mora['vowel_length']
    lengths = [len(re.findall('[ァ-ヴー][ァィゥェォャュョ]?', s.translate(kana))) for s in units]
    if sum(lengths) != len(starts):
        raise ValueError((q.kana, units, lengths, len(starts)))
    times, cursor = [], 0
    for n in lengths:
        times.append(round(starts[cursor] * 1000 / job['speed']) if n else -1)
        cursor += n
    return times

missing = []
results = {}
for subject, rows in cues.items():
    result = {}
    for label, units in rows:
        try:
            times = align(jobs[label], units)
            if label in result:
                assert result[label] == times
            result[label] = times
        except ValueError as e:
            print(subject, label[:18], str(e)[:220])
            missing.append(label)
    print(subject, len(result), 'timed')
    results[subject] = result

if missing: sys.exit(1)
for subject, data in results.items():
    Path('src/data', subject+'Cues.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',',':'))+'\n', encoding='utf-8')
