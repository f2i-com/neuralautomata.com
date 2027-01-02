"""Validate the two frozen English evaluation files using only the standard library."""

import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path

BASE = Path(__file__).resolve().parent
FILES = (("panel.json", "P", 24), ("stress.json", "S", 8))
CATEGORIES = {"actual", "recipient", "speaker", "actor_report", "offer", "plan"}
HASHED = ("panel.json", "stress.json", "NOTES.md", "validate.py")


def check(ok, where, reason):
    if not ok:
        raise ValueError(f"{where}: {reason}")


def validate(filename, prefix, families, texts):
    rows = json.loads((BASE / filename).read_text(encoding="utf-8"))
    expected = [f"{prefix}{i:02d}-{v}" for i in range(1, families + 1) for v in "abcd"]
    check(type(rows) is list and len(rows) == len(expected), filename, "wrong row count")
    prompts = {}
    targets = {}
    categories = set()
    counts = Counter()
    for row, key in zip(rows, expected):
        check(set(row) == {"id", "family", "text", "turns"}, key, "invalid row keys")
        family = key.split("-")[0]
        check(row["id"] == key and row["family"] == family, key, "ID mismatch")
        passage = row["text"]
        check(passage not in texts, key, "repeated passage")
        texts.add(passage)
        parts = re.split(r"(?<=\.)\s+", passage)
        check(1 <= len(parts) <= 4 and all(re.fullmatch(r'[^.?!]+\.', s) for s in parts),
              key, "invalid sentence count or punctuation")
        turns = row["turns"]
        check(type(turns) is list and len(turns) == 4, key, "wrong question count")
        signature = []
        for col, t in enumerate(turns, 1):
            loc = f"{key} turn {col}"
            check(set(t) == {"question", "action", "values", "sentences", "category"},
                  loc, "invalid turn keys")
            q, category = t["question"], t["category"]
            check(type(q) is str and q.endswith("?") and q == q.strip(), loc, "bad question")
            check(category in CATEGORIES, loc, "bad category")
            categories.add(category)
            signature.append((q, category))
            names, cites = t["values"], t["sentences"]
            check(type(names) is list and type(cites) is list, loc, "expected lists")
            check(all(type(i) is int and 1 <= i <= len(parts) for i in cites)
                  and cites == sorted(set(cites)), loc, "invalid sentence IDs")
            check(all(type(n) is str and re.fullmatch("[A-Z][a-z]+", n) for n in names)
                  and len(set(names)) == len(names), loc, "invalid name list")
            check(t["action"] == ("ANSWER" if names else "UNKNOWN")
                  and bool(names) == bool(cites), loc, "inconsistent answer or citations")
            evidence = " ".join(parts[i - 1] for i in cites)
            check(all(re.search(r"\b" + re.escape(n) + r"\b", evidence) for n in names),
                  loc, "name missing from cited sentences")
            targets.setdefault((family, col), set()).add(frozenset(names))
            counts[t["action"]] += 1
            counts["multi_name"] += len(names) > 1
            counts["multi_sentence"] += len(cites) > 1
        check(len({q for q, _ in signature}) == 4, key, "duplicate question")
        check(prompts.setdefault(family, signature) == signature, key, "unmatched questions")
    check(categories == CATEGORIES, filename, "missing category")
    for key, sets in targets.items():
        check(len(sets) >= 2, key, "answer invariant across variants")
    print(filename, families, "families,", len(rows), "passages,", len(rows) * 4, "turns", dict(counts))


def main():
    if sys.argv[1:] not in ([], ["--seal"]):
        raise SystemExit("usage: python validate.py [--seal]")
    texts = set()
    for filename, prefix, families in FILES:
        validate(filename, prefix, families, texts)
    lines = [hashlib.sha256((BASE / f).read_bytes()).hexdigest() + "  " + f for f in HASHED]
    manifest = BASE / "SHA256SUMS"
    if sys.argv[1:]:
        with manifest.open("x", encoding="ascii", newline="\n") as output:
            output.write("\n".join(lines) + "\n")
    check(manifest.read_text(encoding="ascii").splitlines() == lines, manifest, "hash mismatch")
    print("SHA-256 verified for all four files.")


if __name__ == "__main__":
    main()
