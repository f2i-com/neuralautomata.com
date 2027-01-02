"""Run with standard Python 3 from any directory."""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
CATS = set("order speaker listener heard nested belief doubt actual".split())


def check(condition, where):
    if not condition:
        raise ValueError(where)


def validate(filename, prefix, count):
    rows = json.loads((ROOT / filename).read_text(encoding="utf-8"))
    check(len(rows) == count * 4, filename)
    texts, actions, categories = set(), Counter(), Counter()
    for i in range(count):
        key = f"{prefix}{i + 1:02d}"
        group = rows[i * 4:i * 4 + 4]
        questions, values = set(), []
        for row, suffix in zip(group, "abcd"):
            rid = key + "-" + suffix
            check(set(row) == {"id", "family", "text", "turns"}, rid)
            check(row["id"] == rid and row["family"] == key, rid)
            text, turns = row["text"], row["turns"]
            check(text.endswith(".") and text not in texts, rid)
            check(not re.search(r"\b[A-Z]\b|undefined", text), rid)
            texts.add(text)
            sentences = text[:-1].split(". ")
            check(all(s and "." not in s for s in sentences), rid)
            check(len(turns) == len({t["question"] for t in turns}) == 4, rid)
            questions.add(tuple((t["question"], t["category"]) for t in turns))
            values.append(tuple(tuple(sorted(t["values"])) for t in turns))
            for j, t in enumerate(turns, 1):
                pos = f"{rid} turn {j}"
                check(set(t) == {"question", "action", "values", "sentences", "category"}, pos)
                q, a, v, ev, c = (t[k] for k in ("question", "action", "values", "sentences", "category"))
                check(q.endswith("?") and not re.search(r"\b[A-Z]\b|undefined", q), pos)
                check(c in CATS and a in {"ANSWER", "UNKNOWN"}, pos)
                check(isinstance(v, list) and len(set(v)) == len(v), pos)
                check(isinstance(ev, list) and ev == sorted(set(ev)), pos)
                check(all(type(n) is int and 1 <= n <= len(sentences) for n in ev), pos)
                check(bool(v) == bool(ev) == (a == "ANSWER"), pos)
                support = " ".join(sentences[n - 1] for n in ev)
                for name in v:
                    check(re.fullmatch("[A-Z][a-z]+", name) and name in support.split(), pos)
                actions[a] += 1
                categories[c] += 1
        check(len(questions) == 1 and len(set(values)) == 4, key)
        check(all(len(set(col)) > 1 for col in zip(*values)), key)
    check(set(categories) == CATS, filename)
    print(filename, count, "families,", len(rows), "passages,", sum(actions.values()), "turns", dict(actions))
    return texts


def verify_hashes():
    lines = (ROOT / "SHA256SUMS").read_text(encoding="ascii").splitlines()
    files = ["panel.json", "stress.json", "NOTES.md", "validate.py"]
    check(len(lines) == len(files), "manifest")
    for line, name in zip(lines, files):
        actual = sha256((ROOT / name).read_bytes()).hexdigest()
        check(line == actual + "  " + name, name + " digest mismatch")
    print("Verified all four SHA-256 digests.")


if __name__ == "__main__":
    panel = validate("panel.json", "P", 24)
    stress = validate("stress.json", "S", 8)
    check(panel.isdisjoint(stress), "duplicate across sets")
    verify_hashes()
