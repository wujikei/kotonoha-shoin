"""Produce and compare complete Japanese phrases. Publication is a separate, reviewed step."""
import argparse
import re
import subprocess
import sys
from pathlib import Path

from planning import read

SPEAKER = "HachiMic/presets/基米-miao"


def run(*args):
    print(*args, flush=True)
    subprocess.run([sys.executable, "-u", *map(str, args)], check=True)


def narrate(name, books, polish=False):
    if not all(re.fullmatch(r"[a-z0-9-]+", s) for s in (name, *books)):
        raise ValueError("Expected recording and book identifiers")
    if not books or len(set(books)) != len(books):
        raise ValueError(books)
    script = Path("scripts", name + "-text.json")
    first, second, last = (name + suffix for suffix in ("-text", "-reading", "-another"))
    takes = []

    def record(label, mode, sample, degrees, large=False):
        run("storyproof.py", label, *books, "--mode", mode, "--threshold", .46, "--takes", *takes)
        folder = "read-" + label
        run("speak.py", f"scripts/{label}-speech.json", folder, "--ref", f"opener/{sample}",
            "--speaker", SPEAKER, "--size", "1.7B" if large else "0.6B", "--offline",
            "--batch", 5 if large else 20, "--decode", 2, "--temp", degrees,
            "--capacity", 364 if large else 348)
        return folder

    def listen(*folders):
        run("listen.py", "--dictionary", script, "--speaker", "--batch", 10, *folders)
        takes.extend(folders)

    listen(record(first, "speak", "20", .76), record(second, "kana", "19", .73))
    listen(record(last, "kana", "20", .74, large=True))
    if polish:
        listen(record(name + "-evening", "speak", "night", .71),
               record(name + "-village", "kana", "village", .78, large=True))
    run("storyproof.py", name, *books, "--takes", *takes, "--threshold", .48)
    if len(read(f"scripts/{name}-takes")) < len(read(f"scripts/{name}")):
        print("Review missing or unreadable takes before publishing.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("books", nargs="+")
    parser.add_argument("--polish", action="store_true", help="Two more readings of unresolved cues")
    args = parser.parse_args()
    narrate(args.name, args.books, args.polish)
