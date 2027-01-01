"""Check all archived weights, replay the real store and probe fact binding."""

import argparse
import json
import platform
import subprocess
import sys
from itertools import product
from pathlib import Path

sys.dont_write_bytecode = True  # Leave the original sources alone.

from original import trial as four
from original.more import trial as seven
from original.replay import trial as replay
from original.replay.trial import np

ROOT = Path(__file__).resolve().parent
ARCHIVE = ROOT / "original"


def verify_replay():
    # Preserve the source directory, even on Windows with bytecode enabled.
    path = ARCHIVE / "replay"
    actual = subprocess.check_output([sys.executable, "-B", "verify.py"], cwd=path, text=True)
    expected = (path / "results.txt").read_text()
    if expected.splitlines() != actual.splitlines():
        raise ValueError("Replay counts differ from the archive")
    return actual.splitlines()


def probes(predict, test, probabilities):
    # In the canonical test, both questions always appear together.
    # Different colours make changing the query necessary for success.
    diff = test[:, 2] != test[:, 5]
    x = test[diff]
    p = probabilities[diff]
    pred, truth = p.argmax(1), x[:, -1]
    a, b = x[:, 2] - 6, x[:, 5] - 6
    pair = (pred == truth).reshape(-1, 2).all(1)
    swapped = x.copy()
    swapped[:, [2, 5]] = x[:, [5, 2]]
    swapped[:, -1] = np.where(x[:, 6] == x[:, 0], b, a)
    # The modulo holdout remains closed under this intervention.
    if set(map(tuple, swapped)) != set(map(tuple, x)):
        raise ValueError("Colour swap crossed the split")
    swap_pair = (predict(swapped).argmax(1) == swapped[:, -1]).reshape(-1, 2).all(1)
    unique = a[::2] < b[::2]

    missing = test.copy()
    missing[:, :6] = -1
    unnamed = test.copy()
    unnamed[:, [0, 3, 6]] = -1
    delayed = np.concatenate((test[:, :6], np.full((len(test), 4), -1), test[:, 6:]), axis=1)
    # Reuse the same vocabulary and token counts but change word order.
    reordered = test.copy()
    reordered[:, :8] = test[:, [1, 0, 2, 4, 3, 5, 7, 6]]
    will_bill = np.maximum(test[:, 0], test[:, 3]) == 1

    def score(rows):
        return int((predict(rows).argmax(1) == rows[:, -1]).sum())

    return dict(
        distinct_pairs_both=int(pair.sum()),
        both_queries_both_assignments=int((pair & swap_pair & unique).sum()),
        query_changes_choice=int((pred[::2] != pred[1::2]).sum()),
        mean_query_tv=float(np.abs(p[::2] - p[1::2]).sum(1).mean() / 2),
        first_fact_correct=int((pred[::2] == truth[::2]).sum()),
        second_fact_correct=int((pred[1::2] == truth[1::2]).sum()),
        predicts_last_colour=int((pred == b).sum()),
        no_facts=score(missing), no_names=score(unnamed),
        four_tick_delay=score(delayed), changed_order=score(reordered),
        will_bill=score(test[will_bill]),
        class_counts=np.bincount(probabilities.argmax(1), minlength=4).tolist(),
        mean_max_probability=float(probabilities.max(1).mean()),
    )


def inspect_checkpoint(trial, path, trained=None):
    model = json.loads(path.read_text())
    metrics = model["metrics"]
    k = metrics["rules"]
    weights = [np.asarray(model[name], dtype="f") for name in ("W", "O")]
    if sum(w.size for w in weights) != metrics["parameters"] or not all(np.isfinite(w).all() for w in weights):
        raise ValueError(f"Invalid parameters in {path}")

    def predict(rows, **kwargs):
        return trial.run(weights, rows, k, **kwargs)

    test = trial.cases(True)
    train = trial.cases(False)
    if set(map(tuple, train[:, :-1])) & set(map(tuple, test[:, :-1])):
        raise ValueError("Overlapping input sequences")
    p = predict(test)
    np.testing.assert_allclose(p, model["predictions"], atol=1e-4, rtol=0)
    for name, rows, kwargs in [
        ("train", train, {}), ("test", test, {}),
        ("different", test[test[:, 2] != test[:, 5]], {}),
        ("cut", test, {"block": True}), ("equal_mix", test, {"flat": True}),
    ]:
        count = (predict(rows, **kwargs).argmax(1) == rows[:, -1]).sum()
        if [count, len(rows)] != metrics[name]:
            raise ValueError(f"Mismatch in {path} for {name}")
    result = dict(file=path.relative_to(ARCHIVE).as_posix(), **metrics,
                  max_probability_error=float(np.max(np.abs(p - model["predictions"]))),
                  max_query_probability_change=float(np.abs(p[::2] - p[1::2]).max()),
                  always_in_pair=bool(np.all((p.argmax(1) == test[:, 2] - 6) |
                                             (p.argmax(1) == test[:, 5] - 6))),
                  last_colour_count=int((p.argmax(1) == test[:, 5] - 6).sum()))
    if trial is replay:
        result.update(probes(predict, test, p))
    if trained:
        fresh = json.loads((trained / path.name).read_text())
        result.update(retrained_correct=fresh["metrics"]["test"][0],
                      identical_retraining=model == fresh)
    return result


def aggregate(records):
    by_k = [[r for r in records if r["rules"] == k] for k in (1, 3)]
    summaries = {}
    denominators = dict(train=720, test=240, different=192, cut=240, equal_mix=240,
                        distinct_pairs_both=96, both_queries_both_assignments=48,
                        query_changes_choice=96, first_fact_correct=96, second_fact_correct=96,
                        predicts_last_colour=192, no_facts=240, no_names=240, four_tick_delay=240,
                        changed_order=240, will_bill=16)
    for k, group in zip((1, 3), by_k):
        summary = {}
        for name, n in denominators.items():
            counts = [r[name][0] if isinstance(r[name], list) else r[name] for r in group]
            summary[name] = float(np.mean(counts) / n)
        acc = np.array([r["test"][0] / 240 for r in group])
        summary.update(median=float(np.median(acc)), sample_sd=float(acc.std(ddof=1)),
                       low=float(acc.min()), high=float(acc.max()))
        summaries[str(k)] = summary
    deltas = np.array([b["test"][0] - a["test"][0] for a, b in zip(*by_k)])
    # Descriptive paired assessment over seeds, not independent questions.
    flips = np.array(list(product((-1, 1), repeat=len(deltas))))
    summaries["three_minus_one"] = dict(
        mean=float(deltas.mean() / 240), wins=int((deltas > 0).sum()),
        losses=int((deltas < 0).sum()), ties=int((deltas == 0).sum()),
        exact_two_sided_sign_flip=float(np.mean(np.abs(flips @ deltas) >= abs(deltas.sum()))),
        leave_one_seed_out=[float(np.delete(deltas, i).mean() / 240) for i in range(len(deltas))],
    )
    return summaries, denominators


def main():
    if not __debug__:
        raise SystemExit("Run with assertions enabled to verify the reference gradients.")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--retrained", type=Path)
    parser.add_argument("--early", type=Path)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.output and args.output.resolve().is_relative_to(ARCHIVE):
        parser.error("Choose a location outside the source archive.")
    lines = verify_replay()
    records = []
    for stage, trial, directory, seeds in [
        ("four", four, ARCHIVE, 3), ("seven", seven, ARCHIVE / "more", 3),
        ("replay", replay, ARCHIVE / "replay", 10),
    ]:
        trained = args.retrained if stage == "replay" else (args.early / stage if args.early else None)
        for rules, width in [(1, 22), (3, 12)]:
            for seed in range(1, seeds + 1):
                path = directory / f"r{rules}h{width}s{seed}.json"
                records.append(inspect_checkpoint(trial, path, trained))
    summary, denominators = aggregate(records[-20:])
    data = dict(python=platform.python_version(), numpy=np.__version__,
                node=subprocess.check_output(["node", "-v"], text=True).strip(),
                archived_lines_verified=len(lines), summary=summary, denominators=denominators,
                models=records)
    if args.output:
        with args.output.open("x", encoding="utf-8") as output:
            json.dump(data, output, indent=2, allow_nan=False)
            output.write("\n")
    print(json.dumps(summary, indent=2))
    print(f"Verified {len(records)} stored models, {len(lines)} replay rows.")
    if args.retrained or args.early:
        matches = [r["identical_retraining"] for r in records if "identical_retraining" in r]
        print(f"Identical retraining (all weights, scores, predictions): {sum(matches)}/{len(matches)}")


if __name__ == "__main__":
    main()
