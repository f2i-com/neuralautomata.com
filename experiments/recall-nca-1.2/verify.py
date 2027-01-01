"""Independent CPU check for Recall NCA 1.2. Run python -B verify.py [--write].

Only checkpoint loading and inference use the study code. The examples,
grouping, training-set fingerprints and causality checks below are independent.
"""
import argparse
import csv
import hashlib
import json
import statistics
from itertools import combinations, permutations, product
from pathlib import Path

import torch

ROOT = Path(__file__).resolve().parent
NAMES = ("Will", "Bill", "Maya", "Tess", "Luca", "Noor")
PAIRS = set(combinations(range(6), 2))
FOLDS = (
    ((0, 1), (2, 3), (4, 5)),
    ((0, 2), (1, 4), (3, 5)),
    ((0, 3), (1, 5), (2, 4)),
    ((0, 4), (1, 3), (2, 5)),
    ((0, 5), (1, 2), (3, 4)),
)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def split(fold):
    """Each pair starts with six groups of eight, then 16 equal-colour rows."""
    require(0 <= fold < len(FOLDS), f"Unknown fold {fold}")
    held = FOLDS[fold]
    rows = []
    for pair in held:
        for colours in combinations(range(6, 10), 2):
            for a, b in permutations(pair):
                for c, d in permutations(colours):
                    for q in (a, b):
                        rows.append([a, 10, c, b, 10, d, q, 10])
        for c in range(6, 10):
            for a, b in permutations(pair):
                for q in (a, b):
                    rows.append([a, 10, c, b, 10, c, q, 10])
    labels = [{a: c, b: d}[q] - 6 for a, _, c, b, _, d, q, _ in rows]

    # Rebuild the training multiset separately and validate its complement.
    train = []
    for pair in PAIRS.difference(held):
        for a, b in permutations(pair):
            for c, d in product(range(4), repeat=2):
                for q, y in ((a, c), (b, d)):
                    train.append([a, 10, c+6, b, 10, d+6, q, 10, y])
    unique = {tuple(r) for r in rows} | {tuple(r[:-1]) for r in train}
    require(len(rows) == 192 and len(train) == 768 and len(unique) == 960,
            f"Overlapping or incomplete split {fold}")
    fingerprint = hashlib.sha256(bytes(v for r in sorted(train) for v in r)).hexdigest()
    return torch.tensor(rows), torch.tensor(labels), fingerprint


def counts(correct):
    by_name = correct.reshape(3, 64)
    distinct = by_name[:, :48].contiguous()
    return dict(total=correct.numel(), correct=int(correct.sum()),
                pairs=int(distinct.view(-1, 2).all(1).sum()),
                four=int(distinct.view(-1, 4).all(1).sum()),
                eight=int(distinct.view(-1, 8).all(1).sum()))


def check_design():
    require(set().union(*FOLDS) == PAIRS, "Folds must cover each pair exactly once")
    for fold, held in enumerate(FOLDS):
        require(sorted(n for pair in held for n in pair) == list(range(6)),
                f"Unbalanced fold {fold}")
        x, y, _ = split(fold)
        require(counts(x[:, 2]-6 == y) == dict(total=192, correct=120, pairs=0, four=0, eight=0),
                "Query-blind baseline failed")
        correct = torch.ones(192, dtype=torch.bool)
        require(counts(correct) == dict(total=192, correct=192, pairs=72, four=36, eight=18),
                "Perfect-prediction count failed")
        correct[0] = correct[4] = correct[48] = False
        require(counts(correct) == dict(total=192, correct=189, pairs=70, four=34, eight=17),
                "Grouping across orders failed")


@torch.inference_mode()
def check(path):
    from binding import load_model
    meta = json.loads(path.with_suffix(".json").read_text(encoding="utf-8"))
    name, fold, seed = meta["model"], meta["fold"], meta["seed"]
    require(path.stem == f"{name}-f{fold}-s{seed}", "Filename disagrees with record")
    x, y, fingerprint = split(fold)
    require(fingerprint == meta["train_sha256"], "Training multiset differs from expected split")
    model = load_model(path)
    gap = 6 if meta["options"]["interrupt"] else 0
    new_compositions = None
    if model.shared:
        def composition(pair):
            a, b = (model.alphabet[i] for i in pair)
            aa, ab, ba, bb = torch.bincount(2*a+b, minlength=4).tolist()
            return aa, min(ab, ba), max(ab, ba), bb
        training = set(map(composition, PAIRS.difference(FOLDS[fold])))
        new_compositions = sum(composition(p) not in training for p in FOLDS[fold])
        if name == "unique":
            require(len(set(map(composition, PAIRS))) == 15, "Repeated pair composition")

    def run(batch, gap=gap, **options):
        out = model(batch, gap=gap, **options)
        require(out.shape == (len(batch), 4) and torch.isfinite(out).all(), "Invalid logits")
        return out

    def compare(label, correct):
        values = counts(correct)
        for key, value in values.items():
            expected = meta["scores"][label][key]
            require(value == expected, f"{label} {key} expected {expected}, got {value}")
        return values

    def erase(state):
        fast, slow, signal = state
        return torch.zeros_like(fast), slow, torch.zeros_like(signal)

    # Compare corresponding rows in equal-size calls to avoid SIMD roundoff.
    # Capture the actual far cell in both fields, including every bit lane.
    # The query enters on tick 7 + gap and has six edges to cross.
    def trace(batch):
        states = []
        def record(module, inputs, output):
            states.append(output[0][:, -1].clone())
        hooks = [rule.register_forward_hook(record) for rule in (model.core.fast, model.core.slow)]
        try:
            logits = run(batch)
        finally:
            for hook in hooks:
                hook.remove()
        require(len(states) == 2*(15+gap), "Unexpected number of recurrent updates")
        return logits, torch.stack(states[:2*(12+gap)])

    first, left = trace(x[::2].contiguous())
    second, right = trace(x[1::2].contiguous())
    require(torch.equal(left, right), "Query affected reader state before six hops")
    correct = torch.stack([first, second], 1).flatten(0, 1).argmax(1) == y
    score = compare("test", correct)
    immediate = compare("immediate", run(x, gap=0).argmax(1) == y if gap else correct)
    clear6 = compare("clear6", run(x, gap=6, interrupt=erase).argmax(1) == y)
    cut = run(x, cut=True)
    require(torch.equal(cut, run(x[:1].repeat(len(x), 1), cut=True)), "Cut leaked input")
    cut_count = int((cut.argmax(1) == y).sum())
    require(cut_count == meta["scores"]["cut"]["correct"] == 48, "Cut should give 25%")

    per_pair = {f"{NAMES[a]}/{NAMES[b]}": int(row.sum())
                for (a, b), row in zip(FOLDS[fold], correct.reshape(3, 64))}
    return dict(group=path.parent.name, model=name, fold=fold, seed=seed, gap=gap, **score,
                immediate=immediate["correct"], clear6=clear6["correct"],
                first=int(correct[::2].sum()), second=int(correct[1::2].sum()),
                cut=cut_count, per_pair=per_pair, new_compositions=new_compositions)


def summarize(records):
    for group, model in sorted({(r["group"], r["model"]) for r in records}):
        runs = [r for r in records if (r["group"], r["model"]) == (group, model)]
        pair_scores = [v for r in runs for v in r["per_pair"].values()]
        seeds = {r["seed"] for r in runs}
        folds = {r["fold"] for r in runs}
        gap, = {r["gap"] for r in runs}
        averages = {key: statistics.mean(r[key] for r in runs)/den
                    for key, den in (("correct", 192), ("first", 96), ("second", 96),
                                     ("pairs", 72), ("four", 36), ("eight", 18), ("cut", 192),
                                     ("immediate", 192), ("clear6", 192))}
        yield dict(group=group, model=model, checkpoints=len(runs), folds=len(folds),
                   seeds=len(seeds), gap=gap, accuracy=averages["correct"], first=averages["first"],
                   second=averages["second"], paired=averages["pairs"], all_four=averages["four"],
                   all_eight=averages["eight"], worst_pair=min(pair_scores)/64,
                   perfect_pairs=pair_scores.count(64)/len(pair_scores), cut=averages["cut"],
                   novel_composition_pairs=(sum(r["new_compositions"] for r in runs)
                                             if runs[0]["new_compositions"] is not None else None),
                   immediate=averages["immediate"], clear6=averages["clear6"])


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--write", action="store_true", help="Regenerate verified.csv and verified.json")
    args = p.parse_args()
    torch.set_num_threads(4)
    check_design()
    runs = ROOT / "runs"
    models = sorted(runs.glob("*/*.pt"))
    require(models, "No checkpoints found")
    require(set(models) == {p.with_suffix(".pt") for p in runs.glob("*/*-f*-s*.json")},
            "Unpaired checkpoint or record")
    records = []
    for path in models:
        try:
            records.append(check(path))
        except Exception as error:
            raise RuntimeError(f"Failed {path.relative_to(ROOT)}") from error
    report(records, args.write)


def report(records, write):
    summary = list(summarize(records))
    if write:
        payload = dict(
            unit="Raw counts for each checkpoint. First and second refer to the queried fact.",
            denominators=dict(correct=192, first=96, second=96, pairs=72, four=36, eight=18,
                              cut=192, immediate=192, clear6=192, per_pair=64, new_compositions=3),
            grouping="Distinct colours only for pairs, four and eight. Require both questions, "
                     "then both colour assignments, then both fact orders.",
            checks=["training multiset matches the fold complement", "cut logits ignore input",
                    "query cannot change fast or slow reader state through tick 12 plus gap",
                    "immediate and six-tick fast-state erasure counts match logs"],
            checkpoints=records)
        (ROOT/"verified.json").write_text(json.dumps(payload, indent=2)+"\n", encoding="utf-8")
        with (ROOT/"verified.csv").open("w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=summary[0].keys())
            writer.writeheader()
            writer.writerows(summary)
    print(f"CPU checks passed for {len(records)} checkpoints.")
    for r in summary:
        print(f"{r['group']}/{r['model']}  n={r['checkpoints']}  accuracy {r['accuracy']:.2%}"
              f"  all eight {r['all_eight']:.2%}  worst pair {r['worst_pair']:.2%}")


if __name__ == "__main__":
    main()
