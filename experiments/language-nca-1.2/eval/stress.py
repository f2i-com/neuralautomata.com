"""Exploratory wording contrasts on the same 128-slot paths as eval.lengths."""
import json
import random

import torch

from eval.lengths import DEPTHS, MODEL, N, long_infer, trial
from flex import Expanded
from lnca.io import digest
from lnca.planner import EDGES
from lnca.tokens import ROOT

SEED = 351418
WIDTH = 128
PAST = dict(trusts="trusted", follows="followed", helps="helped")
IDIOM = {"trusts": "the person {} has faith in",
         "follows": "the person {} is following",
         "helps": "the person {} lends a hand to"}
STYLES = ("ordered", "neutral", "quoted", "variants", "passive", "nested_passive")


def prompts(name, fields, r):
    edges = fields[:-1]
    parts = {style: [] for style in STYLES}
    changes = 0
    for j, f in enumerate(edges):
        who = name if j == 0 else "that person"
        active = f"Find the person {who} {f}."
        passive = f"Find the person {PAST[f]} by {who}."
        change = r.random() < .15
        changes += int(change)
        filler = r.choice(("amber", "linen", "paper"))
        lure = r.choice([word for word in EDGES if word != f])
        parts["ordered"].append(active)
        for style, word in (("neutral", filler), ("quoted", lure)):
            if change:
                parts[style].append(f'Ignore the word "{word}".')
            parts[style].append(active)
        parts["variants"].append("Find " + IDIOM[f].format(who) + "." if change else active)
        parts["passive"].append(passive)
        if j % 2 == 0:
            if j + 1 < len(edges):
                # Outer passive applies second, although its verb is seen first.
                parts["nested_passive"].append(
                    f"Find the person {PAST[edges[j + 1]]} by the person {PAST[f]} by {who}.")
            else:
                parts["nested_passive"].append(passive)
    surface = [f for j in range(0, len(edges), 2) for f in reversed(edges[j:j + 2])]
    texts = {key: " ".join(clauses + ["Where does that person live?"])
             for key, clauses in parts.items()}
    return texts, changes, surface + ["city"]


def run(model, d):
    items, targets = [], []
    for i in range(N):
        reg, _, fields, first, *_ = trial(d, i, WIDTH)
        start = next(name for name, slot in reg.items() if slot == first[0])
        variants, changes, surface = prompts(start, fields, random.Random(SEED + 1000 * d + i))
        for key in STYLES:
            items.append((variants[key], reg))
            targets.append((key, first[0], fields, changes, surface))
    scores = {key: dict(exact=0, same_length=0, rejected=0, shorter=0, longer=0,
                        wrong_at_right_length=0) for key in STYLES}
    changed = dict(n=0, neutral=0, quoted=0, variants=0)
    swapped = dict(n=0, exact=0, surface_order=0)
    for (key, root, fields, changes, surface), (plan, _) in zip(
            targets, long_infer(model, items), strict=True):
        exact = int(plan == (root, fields))
        score = scores[key]
        score["exact"] += exact
        if plan is None:
            score["rejected"] += 1
        else:
            length = len(plan[1])
            score["same_length"] += int(length == d)
            score["shorter"] += int(length < d)
            score["longer"] += int(length > d)
            score["wrong_at_right_length"] += int(length == d and not exact)
        if changes and key in ("neutral", "quoted", "variants"):
            changed["n"] += int(key == "neutral")
            changed[key] += exact
        if key == "nested_passive" and fields != surface:
            swapped["n"] += 1
            swapped["exact"] += exact
            swapped["surface_order"] += int(plan == (root, surface))
    return dict(reads=d, counts=scores, changed_only=changed, order_differs=swapped)


def main():
    torch.set_num_threads(2)
    model = Expanded(MODEL)
    rows = [run(model, d) for d in DEPTHS]
    for row in rows:
        print(row["reads"], [x["exact"] for x in row["counts"].values()],
              row["changed_only"], row["order_differs"])
    data = dict(exploratory=True, seed=SEED, model=MODEL, width=WIDTH,
                examples_per_style=N, probability_per_link=.15, limit=64,
                sha256={f: digest(ROOT / f) for f in (
                    "eval/stress.py", "eval/lengths.py", "weights/extended-11.npz",
                    f"expanded/{MODEL}.npz")}, results=rows)
    (ROOT / "results/stress.json").write_bytes((json.dumps(data, indent=2) + "\n").encode())


if __name__ == "__main__":
    main()
