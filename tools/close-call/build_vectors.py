"""Builds the word-vector file bundled with the Close Call engine.

Downloads the public GloVe Wikipedia + Gigaword 100-dimension vectors (Stanford NLP, PDDL licence) once,
keeps the most frequent plain lowercase words, L2-normalises and quantises them to int8 and writes
backend/GameArena.Games/Data/close-call.vec.gz, which the engine embeds as a resource.

Usage:  python tools/close-call/build_vectors.py [--rows 40000] [--cache DIR]

Output format (gzip of):
    b"CCV1" | int32 count | int32 dims | count x (uint8 length + ascii word) | count*dims int8 (row-major)
All integers are little-endian. Rows are in frequency order (most frequent first).
"""

from __future__ import annotations

import argparse
import gzip
import re
import struct
import sys
import tempfile
import urllib.request
from pathlib import Path

import numpy as np

SOURCE = (
    "https://github.com/RaRe-Technologies/gensim-data/releases/download/"
    "glove-wiki-gigaword-100/glove-wiki-gigaword-100.gz"
)
ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "backend" / "GameArena.Games" / "Data"
OUTPUT = DATA / "close-call.vec.gz"
SECRETS = DATA / "close-call-secrets.txt"
WORD = re.compile(r"^[a-z]{2,15}$")


def download(cache: Path) -> Path:
    target = cache / "glove-wiki-gigaword-100.gz"
    if target.exists() and target.stat().st_size > 100_000_000:
        print(f"Using cached {target}")
        return target
    print(f"Downloading {SOURCE} (~130 MB) ...")
    partial = target.with_suffix(".part")
    urllib.request.urlretrieve(SOURCE, partial)
    partial.replace(target)
    return target


def read_secrets() -> list[str]:
    lines = SECRETS.read_text(encoding="utf-8").splitlines()
    return [line.strip() for line in lines if line.strip() and not line.startswith("#")]


def load(source: Path, rows: int) -> tuple[list[str], np.ndarray]:
    words: list[str] = []
    vectors: list[np.ndarray] = []
    with gzip.open(source, "rt", encoding="utf-8") as stream:
        header = stream.readline().split()
        dims = int(header[1]) if len(header) == 2 else len(header) - 1
        for index, line in enumerate(stream):
            if index >= rows:
                break
            parts = line.rstrip().split(" ")
            if not WORD.match(parts[0]):
                continue
            words.append(parts[0])
            vectors.append(np.asarray(parts[1:], dtype=np.float32))
    matrix = np.vstack(vectors)
    assert matrix.shape[1] == dims, f"expected {dims} dims, got {matrix.shape[1]}"
    return words, matrix


def quantise(matrix: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    unit = matrix / np.maximum(norms, 1e-9)
    return np.clip(np.rint(unit * 127), -127, 127).astype(np.int8)


def write(words: list[str], quantised: np.ndarray) -> None:
    payload = bytearray(b"CCV1")
    payload += struct.pack("<ii", len(words), quantised.shape[1])
    for word in words:
        encoded = word.encode("ascii")
        payload += struct.pack("<B", len(encoded)) + encoded
    payload += quantised.tobytes(order="C")
    with gzip.GzipFile(OUTPUT, "wb", compresslevel=9, mtime=0) as stream:
        stream.write(payload)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--rows", type=int, default=40_000, help="frequency-ordered source rows to scan")
    parser.add_argument("--cache", type=Path, default=Path(tempfile.gettempdir()), help="download cache directory")
    args = parser.parse_args()

    words, matrix = load(download(args.cache), args.rows)
    vocabulary = set(words)
    missing = [word for word in read_secrets() if word not in vocabulary]
    if missing:
        print("Secret words missing from the vocabulary: " + ", ".join(missing), file=sys.stderr)
        return 1

    write(words, quantise(matrix))
    size = OUTPUT.stat().st_size / 1_048_576
    print(f"Wrote {OUTPUT.relative_to(ROOT)}: {len(words)} words x {matrix.shape[1]} dims, {size:.2f} MB")
    print(f"All {len(read_secrets())} secret words are in the vocabulary.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
