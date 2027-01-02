"""Check the two frozen evaluation sets without printing passages or labels."""
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
SETS = {"panel.json": ("P", 24), "stress.json": ("S", 8)}
CATEGORIES = {"offer", "intent", "visit", "help", "past_home", "current_home", "move", "move_from"}


def check(ok, location, issue):
    if not ok:
        raise ValueError(f"{location} - {issue}")


def inspect(name, prefix, count, texts, questions):
    records = json.loads((ROOT / name).read_text(encoding="utf-8"))
    check(type(records) is list and len(records) == count * 4, name, "record count")
    groups = defaultdict(list)
    counts = Counter()
    categories = set()
    for i, row in enumerate(records):
        family = f"{prefix}{1 + i // 4:02d}"
        uid = family + "-" + "abcd"[i % 4]
        check(set(row) == {"id", "family", "text", "turns"}, uid, "record keys")
        check(row["id"] == uid and row["family"] == family, uid, "identifier mismatch")
        passage = row["text"]
        check(passage.endswith(".") and passage not in texts, uid, "duplicate or incomplete text")
        texts.add(passage)
        sentences = passage[:-1].split(". ")
        check(2 <= len(sentences) <= 4 and all(sentences), uid, "sentence count")
        turns = row["turns"]
        check(len(turns) == 4, uid, "turn count")
        prompt = tuple((t["category"], t["question"]) for t in turns)
        check(len(set(q for _, q in prompt)) == 4, uid, "duplicate turn")
        if groups[family]:
            check(groups[family][0][0] == prompt, uid, "question pairing")
        answer_pattern = tuple(tuple(sorted(t["values"])) for t in turns)
        groups[family].append((prompt, answer_pattern))
        for j, t in enumerate(turns, 1):
            loc = f"{uid}/{j}"
            check(set(t) == {"question", "category", "action", "values", "sentences"}, loc, "turn keys")
            q, cat, act = t["question"], t["category"], t["action"]
            values, refs = t["values"], t["sentences"]
            check(re.match(r"^(Who|Where|Which|Whose|So where)\b.+\?$", q), loc, "question format")
            check(questions.setdefault(q, name) == name, loc, "question repeated across files")
            check(cat in CATEGORIES, loc, "category")
            categories.add(cat)
            check(type(values) is list and type(refs) is list, loc, "array type")
            check(act == ("ANSWER" if values else "UNKNOWN") and bool(values) == bool(refs), loc, "action and support")
            check(all(type(k) is int and 1 <= k <= len(sentences) for k in refs), loc, "evidence index")
            check(refs == sorted(set(refs)), loc, "evidence order")
            check(len(set(values)) == len(values), loc, "duplicate answer")
            support = " ".join(sentences[k - 1] for k in refs).split()
            tokens = {word.strip(",.'") for word in support}
            for v in values:
                check(re.fullmatch(r"[A-Z][a-z]+", v), loc, "single name or city")
                check(v in tokens or v + "'s" in tokens, loc, "answer missing from evidence")
            counts[act] += 1
            counts["multiple"] += len(values) > 1
            counts["linked"] += len(refs) > 1
    check(len(groups) == count, name, "family count")
    for family, members in groups.items():
        check(len(members) == len({a for _, a in members}) == 4, family, "distinct paired answer patterns")
    check(categories == CATEGORIES, name, "category coverage")
    print(f"{name} | {len(groups)} families | {len(records)} passages | {4 * len(records)} turns | "
          f"{counts['ANSWER']} ANSWER | {counts['UNKNOWN']} UNKNOWN | "
          f"{counts['multiple']} multiple values | {counts['linked']} linked evidence")


def main():
    texts, questions = set(), {}
    for name, (prefix, count) in SETS.items():
        inspect(name, prefix, count, texts, questions)
    manifest = (ROOT / "SHA256SUMS").read_text(encoding="ascii").splitlines()
    expected = [hashlib.sha256((ROOT / n).read_bytes()).hexdigest() + "  " + n for n in SETS]
    check(manifest == expected, "SHA256SUMS", "content hash mismatch")
    print("Both files validated. SHA-256 digests match.")


if __name__ == "__main__":
    main()
