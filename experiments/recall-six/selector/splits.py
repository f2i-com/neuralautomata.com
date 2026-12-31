"""Pair and cross-split checks on complete histories and the actual selector windows."""
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path
import re

from worlds import HUE, NAMES, PLACE, ROOM, TOOL


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def rows(path):
    return [json.loads(line) for line in path.read_text(encoding="utf8").splitlines() if line.strip()]


def dump(path, content, lines=False):
    if lines:
        text = "".join(json.dumps(r, separators=(",", ":")) + "\n" for r in content)
    else:
        text = json.dumps(content, indent=2) + "\n"
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(text.encode())
    tmp.replace(path)


def lock(path, obj):
    if path.exists() and json.loads(path.read_text(encoding="utf8")) != obj:
        raise ValueError(f"Refusing mismatched resume at {path}. Choose a fresh --out directory.")
    dump(path, obj)


def update_support(cases, labels):
    """A missing dependency makes the whole proof unavailable."""
    assert len(cases) == len(labels)
    for c, l in zip(cases, labels):
        assert c["id"] == l["id"]
        offsets = [i - c["dropped"] for i in l["support"]]
        assert all(i < len(c["history"]) for i in offsets)
        if any(i < 0 for i in offsets):
            offsets = []
        yield dict(l, support=offsets, absent=not offsets)


def normalize(s):
    return re.findall("[a-z0-9]+", s.lower().replace("'", "").replace("’", ""))


def audit(out, names):
    # Whole examples are compared across splits. Within a split, deliberate swaps
    # and identical visible reset histories remain paired.
    collections = []
    identifiers, worlds = set(), set()
    vocab = set(normalize(" ".join([*NAMES.values(), HUE, PLACE, ROOM, TOOL])))
    counts = {}
    for split in names:
        cases = rows(out / f"{split}.jsonl")
        labels = rows(out / f"{split}.labels.jsonl")
        windows = rows(out / f"{split}.windows.jsonl")
        pairs = defaultdict(list)
        for c, w, l in zip(cases, windows, labels, strict=True):
            key = c["id"]
            assert key == w["id"] == l["id"] and key not in identifiers
            identifiers.add(key)
            assert c["world"] not in worlds
            pairs[c["pair"]].append((c["side"], c["world"], l["correct"]))
            vocab.update(normalize(" ".join(l.get("entities", []))))
            collections.append((split, key, c, w))
        for a, b in pairs.values():
            assert a[0] != b[0] and a[1] == b[1] and a[2] != b[2]
        worlds.update(c["world"] for c in cases)
        counts[split] = dict(pairs=len(pairs), shortened=sum(bool(c["dropped"]) for c in windows),
                             absent=sum(l["absent"] for l in update_support(windows, labels)))

    def compare(scope):
        exact, normalized, delexicalized, near = {}, {}, {}, {}
        trigrams = []
        frequency = Counter()
        for row in collections:
            split, case_id, text = row[0], row[1], row[scope]
            raw = "\n".join([t["user"] + "\n" + t["assistant"] for t in text["history"]] + [text["question"]])
            norm = tuple(normalize(raw))
            delex = tuple("*" if word in vocab or (word.endswith("s") and word[:-1] in vocab) else word for word in norm)
            for source, key in ((exact, raw), (normalized, norm), (delexicalized, delex)):
                previous, other = source.setdefault(key, (split, case_id))
                if previous != split:
                    raise ValueError(f"Split collision {other} / {case_id}")
            grams = set(zip(delex, delex[1:], delex[2:]))
            frequency.update(grams)
            trigrams.append((split, case_id, grams))
        # Exact Jaccard >= 0.8 search. At most floor(n/5) of either string's
        # shingles can be absent from the intersection. Prefix-index rare grams.
        postings = {name: defaultdict(list) for name in names}
        for i, (split, uid, grams) in enumerate(trigrams):
            prefix = sorted(grams, key=lambda gram: (frequency[gram], gram))[:len(grams) // 5 + 1]
            for prior in {j for source in names if source != split for g in prefix for j in postings[source][g]}:
                _, other, rhs = trigrams[prior]
                if 5 * len(grams & rhs) >= 4 * len(grams | rhs):
                    near[uid] = other
            for g in prefix:
                postings[split][g].append(i)
        if near:
            raise ValueError(f"Near duplicate across splits: {next(iter(near.items()))}")
        return dict(exact=0, normalized=0, delexicalized=0, near=0)

    raw = compare(2)
    truncated = compare(3) if any(c["shortened"] for c in counts.values()) else raw
    return dict(splits=counts, complete=raw, afterWindow=truncated,
                nearRule="Jaccard >= 0.8 on delexicalized word trigrams across splits")
