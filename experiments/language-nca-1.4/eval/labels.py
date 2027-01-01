"""Check how well the two training streams' own annotations reconstruct their plans."""
from collections import Counter, defaultdict
from inspect import getgeneratorlocals
from itertools import islice
import json

import numpy as np
import torch

import language
import variety
from lnca.io import ROOT
from syntax13 import EDGES, GOAL, GOALS, LABELS, Lexicon, interpret

SEED = 11
ROWS = 10_000
IDEAL = np.eye(len(LABELS), dtype=np.float32)
# First token of every possible annotated intermediate relation in these grammars.
CUES = {
    "trusts": "trusts trust trusted has relies puts counts places",
    "helps": "helps help helped assists assisted lends offers gives supports aids",
    "follows": "follows follow followed is keeps tracks trails",
}
LINKS = {cue: field for field, cues in CUES.items() for cue in cues.split()}


def sourced(recipe):
    """Read provenance at yield time without changing either stream or its RNG."""
    stream = recipe(SEED, ROWS)
    for i, row in enumerate(stream, 1):
        basic = (getgeneratorlocals(stream)["prior"] if recipe is variety.varied else stream)
        state = getgeneratorlocals(basic)
        # The legacy branch passes on its registry. The new branch yields its labels.
        if state.get("reg") is row[1]:
            source = "phrases.examples"
        elif state.get("labels") is row[3]:
            source = "language.build"
        else:
            assert recipe is variety.varied
            source = "variety.complex_example"
        yield i, row, source


def audit(recipe, lexicon):
    groups = defaultdict(Counter)
    roles = Counter()
    paths = set()
    errors, conflicts = [], []
    rows = sourced(recipe)
    while batch := list(islice(rows, 128)):
        records = lexicon.extract([(q, reg) for _, (q, reg, _, _), _ in batch])
        for (i, (q, reg, fields, labels), source), rec in zip(batch, records, strict=True):
            words, _, starts = rec
            assert len(starts) == len(reg) == 1 and len(words) == len(labels)
            assert sum(t >= GOAL for t in labels) == int(bool(fields))
            assert all(0 <= t < len(LABELS) for t in labels)
            roles.update(labels)
            expected = (next(iter(reg.values())), fields) if fields else None
            decoded, tags = interpret(rec, IDEAL[labels])
            links = [(w, EDGES[(t - 2) % 3]) for w, t in zip(words, labels) if 2 <= t < GOAL]
            wrong = [(w, field) for w, field in links if LINKS[w.casefold()] != field]
            reordered = bool(fields) and [f for _, f in links] != fields[:-1]
            lexical_order = [LINKS[w.casefold()] for w, _ in links]
            if fields:
                paths.add(tuple(fields))
            keys = ["all", source, f"depth_{len(fields)}", fields[-1] if fields else "reject"]
            if reordered:
                keys.append("label_order_differs_from_path")
            if fields and lexical_order != fields[:-1]:
                keys.append("word_order_differs_from_path")
            for key in keys:
                groups[key].update(rows=1, exact=int(decoded == expected),
                                   link_tokens=len(links), cue_conflicts=len(wrong),
                                   conflict_rows=int(bool(wrong)))
            if not wrong and decoded == expected:
                continue
            sample = dict(row=i, source=source, question=q, expected=expected, decoded=decoded,
                          roles=[[t["word"], t["role"], t["emit"]] for t in tags if t["role"]])
            if decoded != expected:
                errors.append(sample)
            if wrong:
                conflicts.append(sample)
    assert groups["all"]["rows"] == ROWS
    return dict(groups=dict(groups), role_counts_by_id=[
        [i, name, roles[i]] for i, name in enumerate(LABELS)
    ], distinct_valid_paths=len(paths), possible_valid_paths=len(GOALS) * sum(len(EDGES)**d for d in range(3)),
                plan_mismatches=errors, cue_conflicts=conflicts)


def main():
    torch.set_num_threads(2)
    lexicon = Lexicon()
    report = dict(seed=SEED, rows_per_recipe=ROWS)
    for recipe in (language.generate, variety.varied):
        key = f"{recipe.__module__}.{recipe.__name__}"
        report[key] = audit(recipe, lexicon)
        print(key, report[key]["groups"]["all"])
    (ROOT / "results/labels.json").write_bytes((json.dumps(report, indent=2, ensure_ascii=False) + "\n").encode())


if __name__ == "__main__":
    main()
