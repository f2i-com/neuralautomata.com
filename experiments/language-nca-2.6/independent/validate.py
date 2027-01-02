"""Check the frozen English identity test sets. Run with Python 3.9+."""
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
FILES = (("panel.json", "P", 20), ("stress.json", "S", 8))
ACTIONS = {"ANSWER", "UNKNOWN", "CLARIFY"}
CATEGORIES = {"full", "nickname", "title", "pronoun", "ambiguous", "cutoff", "chain"}
FOLLOWUP = re.compile(r"\b(he|she|they|him|her|them|their|his)\b", re.I)
MANIFEST = ("panel.json", "stress.json", "NOTES.md", "validate.py")


def require(condition, location, detail):
    if not condition:
        raise ValueError(f"{location}: {detail}")


def chapters(text, label):
    parts = text.split("\n\n")
    require(len(parts) in (4, 6, 8), label, "expected 2 to 4 chapters")
    result = []
    for ix in range(0, len(parts), 2):
        require(parts[ix] == f"Chapter {ix // 2 + 1}", label, "invalid chapter heading")
        body = parts[ix + 1]
        sentences = re.findall(r"[^.\n]+\.", body)
        sentences = [s.strip() for s in sentences]
        require(len(sentences) >= 2 and " ".join(sentences) == body, label, "invalid sentences")
        result.append(sentences)
    return result


def validate(filename, prefix, count, all_texts):
    data = json.loads((HERE / filename).read_text(encoding="utf-8"))
    require(type(data) is list and len(data) == 4 * count, filename, "incorrect story count")
    expected = {f"{prefix}{n:02d}-{v}" for n in range(1, count + 1) for v in "abcd"}
    signatures = {}
    outcomes = defaultdict(set)
    actions, categories = Counter(), Counter()
    for story in data:
        require(set(story) == {"id", "family", "text", "turns"}, filename, "story schema")
        sid, family, text = story["id"], story["family"], story["text"]
        require(sid in expected and family == sid[:-2], sid, "unexpected or duplicate ID")
        expected.remove(sid)
        require(text not in all_texts, sid, "duplicate story")
        all_texts.add(text)
        prose = chapters(text, sid)
        turns = story["turns"]
        require(isinstance(turns, list) and len(turns) == 4, sid, "turn count")
        prior = None
        for n, t in enumerate(turns, 1):
            label = f"{sid} turn {n}"
            require(set(t) == {"question", "limit", "action", "values", "quotes", "category"},
                    label, "turn schema")
            question, limit, category = t["question"], t["limit"], t["category"]
            require(isinstance(question, str) and question.endswith("?"), label, "question")
            require(type(limit) is int and 1 <= limit <= len(prose), label, "chapter limit")
            require(not prior or prior["limit"] <= limit, label, "decreasing limit")
            require(category in CATEGORIES, label, "category")
            key = family, n
            signature = question, limit, category
            require(signatures.setdefault(key, signature) == signature, label, "mismatched variant")
            action, values, quotes = t["action"], t["values"], t["quotes"]
            require(action in ACTIONS, label, "action")
            require(type(values) is list and type(quotes) is list, label, "expected arrays")
            if action == "ANSWER":
                require(len(values) == 1 and isinstance(values[0], str) and values[0].strip(),
                        label, "expected one value")
                require(quotes and len(set(quotes)) == len(quotes), label, "missing or duplicate proof")
                visible = [s for chapter in prose[:limit] for s in chapter]
                require(all(s in visible for s in quotes), label, "quote not a complete visible sentence")
                require(quotes == sorted(quotes, key=visible.index), label, "out-of-order proof")
                require(any(re.search(r"\b" + re.escape(values[0]) + r"\b", s) for s in quotes),
                        label, "value absent from proof")
                for s in quotes:
                    if re.match(r"^(He|She|They) ", s):
                        j = visible.index(s)
                        require(j > 0 and visible[j-1] in quotes, label, "missing local antecedent")
            else:
                require(values == quotes == [], label, "unsupported answer contains gold")
            if FOLLOWUP.search(question):
                require(prior and prior["limit"] == limit and prior["action"] == "ANSWER"
                        and len(prior["values"][0].split()) == 2, label, "follow-up lacks person")
                require(any(prior["values"][0] in s for s in quotes), label, "lost prior person")
            outcomes[key].add((action, tuple(values)))
            actions[action] += 1
            categories[category] += 1
            prior = t
    require(not expected, filename, "missing variant")
    for key, observed in outcomes.items():
        require(len(observed) >= 2, key, "invariant answer")
    require(set(actions) == ACTIONS and set(categories) == CATEGORIES, filename, "coverage")
    require(sum(actions.values()) == 16 * count, filename, "question count")
    print(f"{filename} OK  {count} families  {len(data)} stories  {sum(actions.values())} questions")


def verify_manifest():
    listed = (HERE / "SHA256SUMS").read_text(encoding="ascii").splitlines()
    expected = [hashlib.sha256((HERE / name).read_bytes()).hexdigest() + "  " + name
                for name in MANIFEST]
    require(listed == expected, "SHA256SUMS", "byte-level fingerprint mismatch")
    print("SHA256SUMS OK")


if __name__ == "__main__":
    texts = set()
    for spec in FILES:
        validate(*spec, texts)
    verify_manifest()
