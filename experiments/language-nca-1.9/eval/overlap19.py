"""Audit complete report wording without model predictions. Run python -B -m eval.overlap19."""
from collections import Counter
import json
import re

import language18
import language19
from eval.stress18 import PAIRS
from lnca.io import ROOT, digest, write
from lnca.tokens import FIELDS, GROUPS, VALUES

SEEDS = (11, 23, 47)
KINDS = ("clear", "aside", "qualified", "source")
PANEL = ROOT / "challenge19/panel.json"
OLD = ROOT / "challenge/panel.json"
PILOT = ROOT / "fixtures/pilot-phrasing.json"
INPUTS = (PANEL, OLD, PILOT, ROOT / "eval/stress18.py", ROOT / "language18.py",
          ROOT / "language19.py", ROOT / "lnca/tokens.py", ROOT / "lnca/planner.py",
          ROOT / "eval/overlap19.py")

# Reuse 1.8's normalization verbatim so the audit runs inside the 1.9 release.
TOKEN = re.compile(r"\{(?:p|v|article)\}|[^\W_]+")
ARG = {"ada": "{p}", "bea": "{v}", **{v.casefold(): "{v}" for v in VALUES}}


def normalize(text):
    """Keep semantic role markers in their original order, including for passives."""
    words = TOKEN.findall(text.casefold())
    for i, word in enumerate(words):
        if word in GROUPS["job"] and i and words[i - 1] in ("a", "an"):
            words[i - 1] = "{article}"
        words[i] = ARG.get(word, word)
    if words.count("{p}") != 1 or words.count("{v}") != 1:
        raise ValueError("Expected a single acting person and a single value")
    return " ".join(words)


def normalize_stress(text, actor, value):
    # Substitute whole tokens, including before possessives. A canonical occupation
    # keeps a/an identifiable until normalize() has processed its preceding token.
    target = "artist" if value.casefold() in GROUPS["job"] else "{v}"
    slots = {actor.casefold(): "{p}", value.casefold(): target}
    return normalize(TOKEN.sub(lambda m: slots.get(m[0], m[0]), text.casefold()))


def references():
    old = json.loads(OLD.read_bytes())
    pilot = json.loads(PILOT.read_bytes())
    yield "challenge18", 192, (normalize(item[k]) for item in old for k in ("positive", "withhold"))
    yield "stress18", 48, (normalize_stress(text, actor, value)
                           for _, actor, value, strong, weak in PAIRS for text in (strong, weak))
    yield "pilot", 48, (normalize(text) for group in pilot.values() for text in group)


def summarize(panel, keys, rows):
    matches = {k: sum(item[k] in keys for item in panel.values()) for k in KINDS}
    return dict(rows=rows, distinct_templates=len(keys), matches_by_kind=matches,
                sets_matched=sum(any(t in keys for t in item.values()) for item in panel.values()))


def audit():
    items = json.loads(PANEL.read_bytes())
    assert [item["id"] for item in items] == [f"B{i:03d}" for i in range(1, 73)]
    assert Counter(item["field"] for item in items) == {f: 12 for f in FIELDS}
    panel = {item["id"]: {k: normalize(item[k]) for k in KINDS} for item in items}
    assert len({s for item in panel.values() for s in item.values()}) == 288
    sources, seen = {}, set()
    total = 0
    for name, expected, sentences in references():
        rows = list(sentences)
        assert len(rows) == expected
        keys = set(rows)
        sources[name] = summarize(panel, keys, expected)
        seen.update(keys)
        total += expected
    for module, n in ((language18, 96_000), (language19, 172_800)):
        combined = set()
        for seed in SEEDS:
            keys = set()
            count = 0
            for text, *_ in module.stream(seed, n):
                keys.add(normalize(text))
                count += 1
            assert count == n
            sources[f"{module.__name__}_{seed}"] = summarize(panel, keys, count)
            combined.update(keys)
            total += count
        sources[module.__name__] = summarize(panel, combined, len(SEEDS) * n)
        seen.update(combined)

    sources["union"] = summarize(panel, seen, total)
    novel = {k: [idx for idx, item in panel.items() if item[k] not in seen] for k in KINDS}
    clean = [idx for idx, item in panel.items() if all(s not in seen for s in item.values())]
    assert len(clean) == len(panel) - sources["union"]["sets_matched"]
    return {
        "sha256": {p.relative_to(ROOT).as_posix(): digest(p) for p in INPUTS},
        "sources": sources,
        "clean_ids": clean,
        "novel_by_kind": novel,
    }


if __name__ == "__main__":
    report = audit()
    write(ROOT / "results/overlap19.json", report)
    print("Clean sets", len(report["clean_ids"]))
    print("Unmatched reports", {k: len(ids) for k, ids in report["novel_by_kind"].items()})
