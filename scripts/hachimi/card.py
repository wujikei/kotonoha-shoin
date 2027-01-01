"""Export a single, offline listening sheet from the same recordings as the site."""

import argparse
import base64
import json
import re
from pathlib import Path

from kana import GLIDES, ROWS, VOICED

parser = argparse.ArgumentParser()
parser.add_argument("destination", type=Path)
parser.add_argument("--voices", type=Path, default=Path("public/voices"))
parser.add_argument("--speech", type=Path, default=Path("src/data/speech.json"))
args = parser.parse_args()
source = Path("src/data")
keys = json.loads(args.speech.read_bytes())
marks = {"清音": json.loads((source / "kanaCues.json").read_bytes())}
marks.update(json.loads((source / "variantCues.json").read_bytes()))
listing = (source / "kanaData.ts").read_text("utf8")
data = re.findall(r"(?:hiragana|hira): '([^']+)', (?:katakana|kata): '([^']+)', romaji: '([^']+)'", listing)
by_letter = {cell[0]:cell for cell in data}
tracks = []
for label, rows in [("清音", ROWS), ("濁音", VOICED), ("拗音", GLIDES)]:
    cells = [by_letter[ch] for row in rows for ch in row]
    assert len(marks[label]) == len(cells)
    path = args.voices / (keys["五十音・"+label] + ".wav")
    tracks.append(dict(data=cells,starts=marks[label],sample=base64.b64encode(path.read_bytes()).decode()))
page = Path(__file__).with_name("card.html").read_text("utf8")
page = page.replace("%%tracks%%", json.dumps(tracks,separators=(",",":")))
for tag, name in {
    "art": "themes/haru.png",
    "font": "fonts/kana-shu.woff2",
}.items():
    page = page.replace("%%" + tag + "%%", base64.b64encode((Path("public") / name).read_bytes()).decode())
copyright = Path("public/fonts/shu-OFL.txt").read_text("utf8")
page = page.replace(
    "</body>", '<script type="text/plain" id="font-license">' + copyright + "</script></body>"
)
assert "%%" not in page
args.destination.parent.mkdir(exist_ok=True, parents=True)
args.destination.write_bytes(page.encode())
print(args.destination, args.destination.stat().st_size)
