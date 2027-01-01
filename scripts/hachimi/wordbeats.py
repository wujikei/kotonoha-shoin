"""Align word sheets and reorder exercises to the released recordings, not to earlier takes."""
import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

import soundfile as sf

from judge import mora
from master import marks
from planning import only


# Blended vowels and held nasals have no reliable CTC boundary. Tie edits to the exact take.
EDITS = {
    "c40ecfbce89368": [37, 230],
    "4f545264eb6cb4": [37, 208],
    "27f0190e50f9f2": [46, 228],
    "827af49fb8acd7": [37, 224, 371, 512],
    "95566e0c2ccf19": [36, 242, 342, 513],
    "977cb7ca5d3eed": [37, 205, 332, 441, 579],
}


def align(root, cpu):
    folder = Path("wordbeats")
    folder.mkdir(exist_ok=True)
    src = root / "src/data"
    keys = json.loads((src / "speech.json").read_bytes())
    script = r"""
    require('node:module').registerHooks({resolve(s,ctx,next){
      return next(s.startsWith('.') && !/\.(ts|json)$/.test(s) ? s+'.ts':s,ctx);
    }});
    const {wordPages}=require('./src/data/lessonWords.ts');
    const {orderGuide}=require('./src/data/orderGuide.ts');
    const {lessonData}=require('./src/data/lessonData.ts');
    const words=wordPages.slice(0,15).flatMap(p=>p.words.map(w=>w[1]));
    const orders=orderGuide.map((parts,i)=>[
      wordPages[i].variation?.[0] ?? lessonData[i].reading, parts.map(([r])=>r),
    ]).filter((_,i)=>i!==10);
    console.log(JSON.stringify([words, Object.fromEntries(orders)]));
    """
    words, orders = json.loads(subprocess.check_output(["node", "-e", script], cwd=root))
    readings = sorted(set(words).union(orders))
    for reading in readings:
        stem = keys[reading] + ".wav"
        if len(mora(reading)) > 1 and not (folder / stem).exists():
            shutil.copyfile(root / "public/voices" / stem, folder / stem)
    command = [sys.executable, Path(__file__).with_name("listen.py"), str(folder)]
    subprocess.run(command + (["--cpu"] if cpu else []), check=True)
    cues, puzzle = {}, {}
    for reading in readings:
        parts = orders.get(reading, [])
        target = only(reading)
        if parts:
            assert "".join(parts) == target
            target = "".join(p.removesuffix("は") + "わ" if p.endswith("は") else p for p in parts)
        target = target.replace("を", "お")
        units = mora(target)
        if len(units) == 1:
            continue
        path = folder / (keys[reading] + ".wav")
        y, sr = sf.read(path, dtype="float32")
        assert sr == 24000 and len(y) % 24 == 0
        times = marks(path, target, y, 0)
        starts = []
        pos = 0
        for part in units:
            starts.append(times[pos])
            pos += len(part)
        starts = EDITS.get(keys[reading], starts)
        assert len(starts) == len(units) and starts == sorted(set(starts)) and starts[-1] * 24 < len(y)
        if reading in words:
            cues[reading] = starts
        if parts:
            beat = 0
            puzzle[reading] = []
            for part in parts:
                puzzle[reading].append(starts[beat])
                beat += len(mora(part))
            assert beat == len(starts)
    for name, table in [("wordCues", cues), ("orderCues", puzzle)]:
        data = json.dumps(table, ensure_ascii=False, separators=(",", ":"))
        (src / (name + ".json")).write_bytes((data + "\n").encode())
        print("Aligned", len(table), name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--cpu", action="store_true")
    args = parser.parse_args()
    align(args.root.resolve(), args.cpu)
