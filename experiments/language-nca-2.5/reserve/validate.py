"""Validate the independent reserve and, when present, verify its file hashes."""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
CATEGORIES = set("order listener speaker heard nested belief doubt actual".split())
FILES = ("reserve.json", "NOTES.md", "validate.py")


def check(condition, label):
    if not condition:
        raise ValueError(label)


def main():
    records = json.loads((HERE / FILES[0]).read_text(encoding="utf-8"))
    check(isinstance(records, list) and len(records) == 48, "passage count")
    actions, categories = Counter(), Counter()
    for index in range(12):
        family = f"R{index + 1:02d}"
        signatures, passages = set(), set()
        outcomes = [set() for _ in range(4)]
        for suffix, r in zip("abcd", records[4 * index:4 * index + 4]):
            rid = f"{family}-{suffix}"
            check(set(r) == {"id", "family", "text", "turns"}, rid)
            check((r["id"], r["family"]) == (rid, family), rid)
            passage = r["text"]
            passages.add(passage)
            check(passage.endswith("."), rid)
            sentences = passage[:-1].split(". ")
            check(all(s and "." not in s for s in sentences), rid)
            check(" helped " in passage, rid)
            check(len(r["turns"]) == 4, rid)
            signatures.add(tuple((t["question"], t["category"]) for t in r["turns"]))
            for position, t in enumerate(r["turns"]):
                label = f"{rid} turn {position + 1}"
                check(set(t) == {"question", "category", "action", "values", "sentences"}, label)
                check(t["category"] in CATEGORIES and t["question"].endswith("?"), label)
                a, names, refs = t["action"], t["values"], t["sentences"]
                check(isinstance(names, list) and isinstance(refs, list), label)
                check(a in {"UNKNOWN", "ANSWER"}, label)
                check(bool(names) == bool(refs) == (a == "ANSWER"), label)
                check(len(names) == len(set(names)), label)
                check(sorted(set(refs)) == refs, label)
                check(all(type(i) is int and 1 <= i <= len(sentences) for i in refs), label)
                evidence = " ".join(sentences[i - 1] for i in refs).split()
                for name in names:
                    check(re.fullmatch("[A-Z][a-z]+", name) and name in evidence, label)
                outcomes[position].add((a, frozenset(names)))
                categories[t["category"]] += 1
                actions[a] += 1
        check(len(passages) == 4 and len(signatures) == 1, family)
        check(all(len(x) >= 2 for x in outcomes), family)
    check(sum(actions.values()) == 192, "turn count")
    check(0.15 <= actions["UNKNOWN"] / 192 <= 0.30, "unknown fraction")
    check(set(categories) == CATEGORIES and categories["nested"] >= 64, "categories")
    print("48 passages, 192 turns", dict(actions), dict(categories))
    manifest = HERE / "SHA256SUMS"
    if manifest.exists():
        hashes = manifest.read_text(encoding="ascii").splitlines()
        check(hashes == [sha256((HERE / f).read_bytes()).hexdigest() + "  " + f for f in FILES],
              "SHA256SUMS mismatch")
        print("SHA256SUMS verified")
    else:
        print("No SHA256SUMS present. Structure checked only.")


if __name__ == "__main__":
    main()
