"""Deterministic, paired fact probes. Only 'text' is visible to neural models."""
from pathlib import Path
import itertools
import json
import random
import re

ROOT = Path(__file__).resolve().parent
NAMES = "will bill maya tess luca noor".split()
COLORS = "red blue green gold".split()
CHAT = "how are you i am fine"
VOCAB = ["<unk>"] + NAMES + COLORS + ["likes", "knows"] + CHAT.split() + ["is", "liked", "by"]
IDS = {word: i for i, word in enumerate(VOCAB)}


def encode(text):
    return [IDS.get(token, 0) for token in re.findall("[a-z]+", text.lower())]


def probes(heldout=True):
    out = {}
    rng = random.Random(1997 + int(heldout))

    def add(key, facts, path, answer, text=None):
        if text is None:
            text = " ".join(w for row in [*facts, path] for w in row)
        out.setdefault(key, []).append(dict(text=text, facts=facts, path=path, answer=answer))

    for a, b in itertools.permutations(range(6), 2):
        for c, d in itertools.product(range(4), repeat=2):
            if ((a + b + c + d) % 4 == 0) != heldout:
                continue
            x, y = NAMES[a], NAMES[b]
            u, v = COLORS[c], COLORS[d]
            z = rng.choice([n for n in NAMES if n not in (x, y)])
            w = rng.choice(COLORS)
            stale = (c+1) % 4
            if not heldout:
                # Protect the split even in substrings of longer lessons.
                w = rng.choice([COLORS[j] for j in range(4)
                                if (a + NAMES.index(z) + c + j) % 4 and (b + NAMES.index(z) + d + j) % 4])
                stale = rng.choice([j for j in range(4) if j != c and (a+b+j+d) % 4])
            f = [[x, "likes", u], [y, "likes", v]]
            body = " ".join(f[0] + f[1])
            for q, label in ((x, u), (y, v)):
                path = [q, "likes"]
                add("pilot", f, path, label)
                if {a, b} == {0, 1}:
                    add("identity", f, path, label)
                add("swap", [[x, "likes", v], [y, "likes", u]], path, v if q == x else u)
                add("repeat", f + [f[0]], path, label)
                add("delay", f, path, label, f"{body} {CHAT} {q} likes")
                add("long", f, path, label, f"{body} {(CHAT + ' ') * 4}{q} likes")
                add("triple", f + [[z, "likes", w]], path, label)
                add("correction", [[x, "likes", COLORS[stale]], f[1], f[0]], path, label)
                add("syntax", f, path, label, f"{u} is liked by {x} {v} is liked by {y} {q} likes")
                add("fresh", [["ada", "likes", u], ["omar", "likes", v]],
                    ["ada" if q == x else "omar", "likes"], label)
                add("hop", f + [[z, "knows", q]], [z, "knows", "likes"], label)
    # Warm-up uses single facts, disjoint from the two-fact templates.
    for a, x in enumerate(NAMES):
        for c, u in enumerate(COLORS):
            if ((a + c) % 4 == 0) == heldout:
                add("one", [[x, "likes", u]], [x, "likes"], u)
    return out


def curriculum(heldout=True):
    rows = probes(heldout)
    # Two candidate links per context. Both sources get queried, and each
    # source can refer to either target regardless of the order of the facts.
    rows["paths"] = []
    for row in rows["pilot"][::2]:
        a, b = row["facts"]
        z, t = [n for n in NAMES if n not in (a[0], b[0])][:2]
        for left, right in ((a, b), (b, a)):
            facts = [a, b, [z, "knows", left[0]], [t, "knows", right[0]]]
            for q, answer in ((z, left[2]), (t, right[2])):
                path = [q, "knows", "likes"]
                text = " ".join(w for fact in [*facts, path] for w in fact)
                rows["paths"].append(dict(text=text, facts=facts, path=path, answer=answer))
    return rows


if __name__ == "__main__":
    data = ROOT / "data"
    data.mkdir(exist_ok=True)
    rows = probes()
    (data / "probes.json").write_text(json.dumps(rows, separators=(",", ":")) + "\n", encoding="utf8", newline="\r\n")
    print({key: len(value) for key, value in rows.items()})
