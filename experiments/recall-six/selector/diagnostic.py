"""Evaluation is separate from training. The packed writer receives only IDs."""
from collections import Counter, defaultdict
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
import torch

from model import Selector, choose, data
from splits import digest, dump, lock, rows, update_support


HERE = Path(__file__).resolve().parent
BATCH = 64
BOOTSTRAPS = 10000


def load(out, run, device):
    model = Selector()
    snapshot = torch.load(out / f"{run}.pt", map_location="cpu", weights_only=True)
    model.load_state_dict(snapshot["best"]["state"])
    return model.eval().to(device)


@torch.inference_mode()
def references(out, run, cases, inputs, device):
    model = load(out, run, device)
    logits = []
    ids, meta = inputs
    for i in range(0, len(cases), BATCH):
        scores = model.evidence(ids[i:i+BATCH], meta[i:i+BATCH])[0]
        logits.extend(scores.cpu().tolist())
    expected = []
    for case, padded in zip(cases, logits, strict=True):
        costs = case["costs"]
        scores = padded[:len(costs)+1]
        selection = choose(scores, costs, case["cap"])
        expected.append(dict(id=case["id"], scores=scores, selected=selection))
    dump(out / f"{run}.reference.jsonl", expected, True)
    # Temporary unverified file. Only diagnose.mjs can promote it after parity.
    with (out / f"{run}.bin.tmp").open("wb") as stream:
        stream.write(b"RS01")
        names = ("embed.weight", "position", "prev", "following", "scorer.0.weight",
                 "scorer.0.bias", "scorer.2.weight", "scorer.2.bias")
        weights = model.state_dict()
        for name in names:
            stream.write(weights[name].cpu().numpy().astype("<f4").tobytes())


@torch.inference_mode()
def offline_rank(out, runs, cases, labels, device):
    """An auxiliary reply-head check AFTER generation. This is not packed-writer NLL."""
    ids, meta, _, _ = data(cases, device, labels)
    output = {}
    for run in runs:
        model = load(out, run, device)
        ref = rows(out / f"{run}.reference.jsonl")
        for i in range(0, len(cases), BATCH):
            batch = slice(i, i + BATCH)
            ranks, evidence, _ = model.rank(ids[batch], meta[batch])
            for r, ev, case, reference, label in zip(ranks.tolist(), evidence.tolist(), cases[batch],
                                                    ref[batch], labels[batch], strict=True):
                np.testing.assert_allclose(ev[:len(reference["scores"])], reference["scores"], rtol=0., atol=1e-4)
                j = label["correct"]
                output[f"{run}/{case['id']}"] = dict(scores=r, win=r[j] > max(r[:j]+r[j+1:]))
    dump(out / "offline-rank.jsonl", [dict(id=key, **v) for key, v in output.items()], True)
    return output


def effects(all_rows):
    """Compute paired intervals on the independent worlds, keeping seeds and sides together."""
    worlds = defaultdict(lambda: defaultdict(list))
    for row in all_rows:
        worlds[row["world"]][row["run"]].append(row)
    pairs = defaultdict(dict)
    for world, runs in worlds.items():
        for run, sides in runs.items():
            assert len(sides) == 2 and len({r["side"] for r in sides}) == 2
            pairs[world][run] = dict(family=sides[0]["family"], exact=sum(r["exact"] for r in sides) / 2.,
                                     raw=all(r["grade"] == "pass" for r in sides),
                                     rank=all(r["rank"] for r in sides))
    names = list(next(iter(pairs.values())))
    arms = {a: [n for n in names if n.split("-")[0] == a] for a in ("joint", "reply", "recency", "overlap", "gold")}
    sections = ["all", "visibleFacts", "factual", *sorted({s["family"] for s in all_rows})]
    results = {}
    for section in sections:
        def use(family):
            return (section == "all" or family == section or (section == "factual" and family != "intent")
                    or (section == "visibleFacts" and family not in ("intent", "reset")))
        group = [p for p in pairs.values() if use(p[names[0]]["family"])]
        rng = np.random.default_rng(62905)
        sample = rng.integers(0, len(group), size=(BOOTSTRAPS, len(group)), dtype=np.int32)
        fields = {}
        for measure in ["exact", "raw", "rank"]:
            if measure == "raw" and section in ("all", "intent"):
                continue
            by_arm = {arm: np.array([[p[n][measure] for n in runs] for p in group], dtype=float).mean(1)
                      for arm, runs in arms.items() if measure != "rank" or arm in ("reply", "joint")}
            estimates = {}
            for arm in by_arm:
                if arm == "joint":
                    continue
                diffs = (by_arm["joint"] - by_arm[arm]) * 100
                means = diffs[sample].mean(1)
                estimates[f"joint-{arm}"] = dict(pp=diffs.mean(), ci95=np.percentile(means, [2.5, 97.5]).tolist())
            fields[measure] = dict(worlds=len(group), means={k: v.mean() for k, v in by_arm.items()}, differences=estimates)
        results[section] = fields
    return results


def metrics(records):
    counts = {k: sum(int(row[k]) for row in records) for k in ("matched", "predicted", "required", "exact", "overflow")}
    t, p, n = (counts[k] for k in ("matched", "predicted", "required"))
    by_world = defaultdict(list)
    for row in records:
        by_world[row["world"]].append(row)
    pairs = list(by_world.values())
    factual = [s for s in pairs if s[0]["family"] != "intent"]
    strict = sum(all(r["grade"] == "pass" for r in s) for s in factual)
    upper = sum(all(r["grade"] != "fail" for r in s) for s in factual)
    ranked = [s for s in pairs if s[0]["rank"] is not None]
    return dict(**counts, sides=len(records), precision=t/p if p else None, recall=t/n if n else None,
                status=Counter(r["status"] for r in records), pending=sum(r["grade"] == "pending" for r in records),
                rawSides=[sum(r["grade"] == "pass" for s in factual for r in s), 2*len(factual)],
                rawPairs=[strict, len(factual)], possibleRawPairs=[upper, len(factual)],
                offlineRankPairs=[sum(all(r["rank"] for r in s) for s in ranked), len(ranked)])


def scoreboard(out, selections, cases, support, ranks, summaries):
    raw = {r["id"]: r for r in rows(out / "generated.jsonl")}
    grades = {r["id"]: r["judgment"] for r in rows(out / "grades.jsonl")}
    metadata = {c["id"]: c for c in cases}
    truth = {s["id"]: set(s["support"]) for s in support}
    records = []
    for selected in selections:
        trial = selected["id"]
        case_id = selected["caseId"]
        observed = set(selected["selected"])
        target = truth[case_id]
        records.append(dict(id=trial, run=selected["run"], world=metadata[case_id]["world"], side=metadata[case_id]["side"],
                            family=metadata[case_id]["family"], predicted=len(observed), required=len(target),
                            matched=len(observed & target), exact=observed == target, overflow=selected["overflow"],
                            status=raw.get(trial, {}).get("status", "missing"), grade=grades[trial],
                            rank=ranks.get(trial, {}).get("win")))
    runs = sorted({r["run"] for r in records})
    assert len(records) == len(cases)*len(runs) == len({r["id"] for r in records})
    dump(out / "scored.jsonl", records, True)
    by_run = {}
    for run in runs:
        subset = [r for r in records if r["run"] == run]
        groups = {family: metrics([r for r in subset if r["family"] == family]) for family in sorted({r["family"] for r in subset})}
        by_run[run] = dict(overall=metrics(subset), family=groups)
        print(run, by_run[run]["overall"], flush=True)
    report = dict(schedule=len(records), generated=len(raw), runs=by_run, paired=effects(records),
                  chosenEpochs={s["run"]: s["bestEpoch"] for s in summaries},
                  parity=json.loads((out / "parity.json").read_text()))
    dump(out / "results.json", report)


def evaluate(out, summaries, device):
    runs = [s["run"] for s in summaries]
    writer = HERE.parent / "batch.py"
    source = [HERE / "selector.mjs", HERE / "diagnose.mjs", Path(__file__), writer, HERE.parent / "eval/score.mjs",
              HERE.parents[1] / "recall-chat/recall.bin"]
    lock(out / "diagnostic.json", dict(training=digest(out / "manifest.json"),
                                      models={s["run"]: s["best"] for s in summaries},
                                      files={p.name: digest(p) for p in source}, bootstraps=BOOTSTRAPS,
                                      bootstrapSeed=62905, greedySeed=0, writerBatch=BATCH))
    windows = rows(out / "test.windows.jsonl")
    inputs = data(windows, device)
    for run in runs:
        references(out, run, windows, inputs, device)
    run_js = ["node", HERE / "diagnose.mjs", out]
    subprocess.run([*run_js, "select", *runs], check=True)
    print("Selector parity passed.", flush=True)
    # The oracle has a separate process and passes source indices alone to the formatter.
    labels = list(update_support(windows, rows(out / "test.labels.jsonl")))
    dump(out / "oracle.jsonl", [dict(id=l["id"], support=l["support"]) for l in labels], True)
    subprocess.run([*run_js, "gold"], check=True)
    selections = rows(out / "predictions.jsonl") + rows(out / "gold.jsonl")
    inputs = [dict(id=s["id"], ids=s["ids"]) for s in selections]
    dump(out / "writer.jsonl", inputs, True)
    subprocess.run([sys.executable, "-B", writer, "--device", str(device), "--batch", str(BATCH),
                    "--input", out / "writer.jsonl", "--output", out / "generated.jsonl"], check=True)
    subprocess.run([*run_js, "grade"], check=True)
    ranks = offline_rank(out, runs, windows, labels, device)
    scoreboard(out, selections, rows(out / "test.jsonl"), labels, ranks, summaries)
