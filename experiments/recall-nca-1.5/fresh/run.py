"""Replay six pre-labelled conversations on the final five models."""
import csv
import hashlib
import json
import os
from pathlib import Path
import sys
from unicodedata import normalize

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT))
os.environ["OPENBLAS_NUM_THREADS"] = "1"
from recall import Session, Network

FROZEN = "e4df5d247bdbb71bbf70c3feb9e4fd454f68781fe3f4b3da1720610e8a1754c4"


def key(value):
    return normalize("NFC", value).casefold()


def evaluate(text, seed):
    net = Network(seed)
    for line in text.splitlines():
        if not line:
            continue
        if line.startswith("# "):
            _, style, scene = line.split()
            grid = Session(net)
            index = 0
            continue
        index += 1
        if line.startswith("? "):
            gold, utterance = line[2:].split(" | ")
            try:
                answer, scores = grid.ask(utterance)
                error = ""
                confidence = round(float(max(scores)), 8)
            except ValueError as exc:
                answer, confidence, error = "", "", str(exc)
            mode, parsed = "question", ""
            correct = int(key(gold) == key(answer))
        else:
            mode = "statement"
            utterance = line
            record = grid.tell(utterance)
            error = record["error"]
            parsed = " ".join(record[k] for k in ("act", "source", "person", "relation", "value")).strip()
            gold = answer = confidence = correct = ""
        yield dict(style=style, scene=scene, seed=seed, turn=index, mode=mode, utterance=utterance,
                   parsed=parsed, error=error, gold=gold, prediction=answer,
                   top_probability=confidence, correct=correct)


def summary(rows, style, seed):
    group = [r for r in rows if (seed == "all" or seed == r["seed"])
             and (style == "all" or style == r["style"])]
    queries = [r for r in group if r["mode"] == "question"]
    reports = [r for r in group if r["mode"] == "statement"]
    sessions = {(r["seed"], r["scene"]) for r in queries}
    failed = {(r["seed"], r["scene"]) for r in queries if not r["correct"]}
    return dict(style=style, seed=seed, sessions=len(sessions), perfect=len(sessions)-len(failed),
                statements=len(reports), rejected_statements=sum(bool(r["error"]) for r in reports),
                questions=len(queries), rejected_questions=sum(bool(r["error"]) for r in queries),
                incorrect_answers=sum(not r["correct"] and not r["error"] for r in queries),
                correct=sum(r["correct"] for r in queries))


def write(filename, rows):
    with (HERE / filename).open("w", encoding="utf8", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=rows[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


if __name__ == "__main__":
    text = (HERE / "dialogues.txt").read_text(encoding="utf8")
    assert hashlib.sha256(text.encode()).hexdigest() == FROZEN
    rows = [r for i in range(1, 6) for r in evaluate(text, i)]
    scores = [summary(rows, style, seed) for style in ("direct", "conversational", "all")
              for seed in (1, 2, 3, 4, 5, "all")]
    assert scores[-1]["questions"] == 150
    write("predictions.csv", rows)
    write("summary.csv", scores)
    paths = ["fresh/dialogues.txt", "recall.py", "language.py"] + [
        f"runs/seed-{i}.json" for i in range(1, 6)]
    hashes = {name: hashlib.sha256((ROOT / name).read_bytes()).hexdigest() for name in paths}
    (HERE / "hashes.json").write_bytes((json.dumps(hashes, indent=2)+"\n").encode())
    for score in scores[5::6]:
        print(score)
