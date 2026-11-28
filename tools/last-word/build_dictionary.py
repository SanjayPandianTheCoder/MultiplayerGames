"""Builds the Last Word Standing dictionary.

Downloads the ENABLE word list (public domain, made for word games) and marks the "common" words: ENABLE words
that are also among the most frequent words of the bundled Close Call vectors. Every ENABLE word is a valid
answer; common words decide whether a letter set is fair and supply the example answers shown at the reveal.

Usage:  python tools/last-word/build_dictionary.py [--common 20000]

Writes backend/GameArena.Games/Data/last-word-dictionary.txt.gz: one lowercase word per line, common words
prefixed with "*". Run tools/close-call/build_vectors.py first if close-call.vec.gz is missing.
"""

from __future__ import annotations

import argparse
import gzip
import struct
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "backend" / "GameArena.Games" / "Data"
VECTORS = DATA / "close-call.vec.gz"
OUTPUT = DATA / "last-word-dictionary.txt.gz"
SOURCE = "https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt"
USER_AGENT = "GameArenaContentBuilder/1.0"
MIN_LENGTH, MAX_LENGTH = 3, 15


def frequent_words(limit: int) -> list[str]:
    raw = gzip.open(VECTORS).read()
    count, _ = struct.unpack("<ii", raw[4:12])
    offset, words = 12, []
    for _ in range(min(count, limit)):
        length = raw[offset]
        words.append(raw[offset + 1 : offset + 1 + length].decode("ascii"))
        offset += 1 + length
    return words


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--common", type=int, default=20_000, help="how many frequent words count as common")
    args = parser.parse_args()

    request = urllib.request.Request(SOURCE, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=60) as response:
        enable = response.read().decode("ascii").split()
    words = sorted({w.strip().lower() for w in enable if w.isalpha() and MIN_LENGTH <= len(w) <= MAX_LENGTH})
    frequent = set(frequent_words(args.common))
    common = [w for w in words if w in frequent and len(w) >= 4]

    lines = [("*" + w) if w in frequent and len(w) >= 4 else w for w in words]
    with gzip.GzipFile(OUTPUT, "wb", compresslevel=9, mtime=0) as stream:
        stream.write(("\n".join(lines) + "\n").encode("ascii"))
    print(f"Wrote {OUTPUT.relative_to(ROOT)}: {len(words)} words, {len(common)} common, "
          f"{OUTPUT.stat().st_size / 1024:.0f} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
