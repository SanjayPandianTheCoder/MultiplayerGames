"""Builds the Word Bridge puzzle list from the bundled Close Call word vectors.

A puzzle is a start and a target word that are far apart in meaning (direct score below MAX_DIRECT) but can be
bridged at the link threshold through 2-4 intermediate words. The script stores one shortest bridge per puzzle,
so the server never has to search the word graph at runtime.

Very general words ("because", "change", "fact") link to hundreds of others and would make every puzzle trivial,
so any word with more than HUB_LINKS links is blocked: it can't be played and never appears in a bridge.

Usage:  python tools/word-bridge/build_pairs.py [--count 400] [--seed 7]

Run tools/close-call/build_vectors.py first if close-call.vec.gz is missing. Writes
backend/GameArena.Games/Data/word-bridge-pairs.json and word-bridge-blocked.txt. Takes a few minutes.
"""

from __future__ import annotations

import argparse
import gzip
import json
import random
import struct
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "backend" / "GameArena.Games" / "Data"
VECTORS = DATA / "close-call.vec.gz"
WORDS = DATA / "close-call-secrets.txt"
OUTPUT = DATA / "word-bridge-pairs.json"
BLOCKED = DATA / "word-bridge-blocked.txt"

# Must match WordBridge.LinkThreshold. Links are tested exactly on the int8 vectors: dot * 100 >= 55 * 127^2.
LINK_THRESHOLD = 55
MAX_DIRECT = 25
MIN_BRIDGE, MAX_BRIDGE = 2, 4
HUB_LINKS = 300
# Bridges only use the most frequent words, so the stored answer is something players would think of.
BRIDGE_VOCABULARY = 20_000
MAX_USES = 4


def load() -> tuple[list[str], np.ndarray]:
    raw = gzip.open(VECTORS).read()
    assert raw[:4] == b"CCV1", "unknown vector format"
    count, dims = struct.unpack("<ii", raw[4:12])
    offset, words = 12, []
    for _ in range(count):
        length = raw[offset]
        words.append(raw[offset + 1 : offset + 1 + length].decode("ascii"))
        offset += 1 + length
    matrix = np.frombuffer(raw[offset:], dtype=np.int8).reshape(count, dims).astype(np.int32)
    return words, matrix


def endpoints() -> list[str]:
    lines = WORDS.read_text(encoding="utf-8").splitlines()
    return [line.strip() for line in lines if line.strip() and not line.startswith("#")]


def link_graph(matrix: np.ndarray, limit: int) -> list[list[int]]:
    """Adjacency lists of every pair of words (within the first `limit`) that link, built in chunks."""
    linked = LINK_THRESHOLD * 127 * 127
    vocabulary = matrix[:limit].T.copy()
    graph: list[list[int]] = []
    for begin in range(0, limit, 500):
        dots = (matrix[begin : begin + 500] @ vocabulary) * 100
        for offset, row in enumerate(dots):
            neighbours = np.nonzero(row >= linked)[0]
            graph.append([int(n) for n in neighbours if n != begin + offset])
    return graph


def shortest_bridge(start: int, target: int, graph: list[list[int]]) -> list[int] | None:
    """Breadth-first search over linked words; returns the intermediate words of one shortest path."""
    parent = {start: -1}
    frontier = [start]
    for _ in range(MAX_BRIDGE + 1):
        following = []
        for node in frontier:
            for neighbour in graph[node]:
                if neighbour not in parent:
                    parent[neighbour] = node
                    following.append(neighbour)
        if target in parent:
            path, node = [], parent[target]
            while node != start:
                path.append(node)
                node = parent[node]
            return path[::-1]
        frontier = following
        if not frontier:
            return None
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--count", type=int, default=400)
    parser.add_argument("--seed", type=int, default=7)
    args = parser.parse_args()

    words, matrix = load()
    index = {word: i for i, word in enumerate(words)}
    pool = [word for word in endpoints() if word in index]
    limit = max(BRIDGE_VOCABULARY, *(index[word] + 1 for word in pool))
    print(f"Building the link graph for all {len(words)} words ...")
    full = link_graph(matrix, len(words))
    blocked = {i for i, neighbours in enumerate(full) if len(neighbours) > HUB_LINKS}
    graph = [[n for n in neighbours if n < limit and n not in blocked] for neighbours in full[:limit]]
    pool = [word for word in pool if index[word] not in blocked]
    print(f"Blocked {len(blocked)} hub words; {len(pool)} usable endpoint words.")
    rng = random.Random(args.seed)
    uses: dict[str, int] = {}
    seen: set[frozenset[str]] = set()
    pairs = []
    attempts = 0
    while len(pairs) < args.count and attempts < args.count * 30:
        attempts += 1
        start, target = rng.sample(pool, 2)
        key = frozenset((start, target))
        if key in seen or uses.get(start, 0) >= MAX_USES or uses.get(target, 0) >= MAX_USES:
            continue
        seen.add(key)
        a, b = index[start], index[target]
        if int(matrix[a] @ matrix[b]) * 100 >= MAX_DIRECT * 127 * 127:
            continue
        bridge = shortest_bridge(a, b, graph)
        if bridge is None or not MIN_BRIDGE <= len(bridge) <= MAX_BRIDGE:
            continue
        pairs.append({"start": start, "target": target, "bridge": [words[i] for i in bridge]})
        uses[start] = uses.get(start, 0) + 1
        uses[target] = uses.get(target, 0) + 1
        if len(pairs) % 50 == 0:
            print(f"  {len(pairs)} puzzles ({attempts} attempts)")

    if len(pairs) < args.count:
        print(f"Only found {len(pairs)} puzzles after {attempts} attempts.", file=sys.stderr)
        return 1
    header = f"# Word Bridge: words too general to play (more than {HUB_LINKS} links). Generated by build_pairs.py.\n"
    BLOCKED.write_text(header + "\n".join(sorted(words[i] for i in blocked)) + "\n", encoding="utf-8")
    OUTPUT.write_text(json.dumps(pairs, indent=0, separators=(",", ":")) + "\n", encoding="utf-8")
    lengths = [len(p["bridge"]) for p in pairs]
    print(f"Wrote {OUTPUT.relative_to(ROOT)}: {len(pairs)} puzzles, "
          f"bridge lengths 2/3/4: {lengths.count(2)}/{lengths.count(3)}/{lengths.count(4)}; {len(blocked)} words blocked.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
