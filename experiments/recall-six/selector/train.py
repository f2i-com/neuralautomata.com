"""Offline selector experiment. Use --smoke or --full. Resume at epoch boundaries."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import time

os.environ.setdefault("CUBLAS_WORKSPACE_CONFIG", ":4096:8")
import torch

from model import Selector, WIDTH, data, objectives
from splits import audit, digest, dump, lock, rows, update_support
from worlds import generate

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
BATCH = 32
LR = .001
OBJECTIVES = {"reply": 0., "joint": .5}


def prepare(out, full):
    mode = "full" if full else "smoke"
    test = out / "fixtures"
    subprocess.run(["node", HERE.parent / "eval/fixtures.mjs", "--" + mode, "--out", test], check=True)
    shutil.copyfile(test / "cases.jsonl", out / "test.jsonl")
    shutil.copyfile(test / "labels.jsonl", out / "test.labels.jsonl")
    discarded = {}
    for split, count in (("train", 8000 if full else 96), ("dev", 800 if full else 24)):
        cases, labels, discarded[split] = generate(split, count)
        dump(out / f"{split}.jsonl", cases, True)
        dump(out / f"{split}.labels.jsonl", labels, True)
    names = ["train", "dev", "test"]
    subprocess.run(["node", HERE / "windows.mjs", out, *names], check=True)
    report = dict(audit(out, names), discarded=discarded)
    print("Split checks", report, flush=True)
    return report


def protocol(out, full, device):
    report = prepare(out, full)
    files = [HERE / f for f in ("train.py", "worlds.py", "model.py", "splits.py", "windows.mjs")]
    files += [HERE.parent / f for f in ("released.mjs", "eval/fixtures.mjs")]
    files += [HERE.parents[1] / "recall-chat/tokenizer.json"]
    recipe = dict(run="full" if full else "smoke", width=WIDTH, optimizer="AdamW", lr=LR,
                  batchPairs=BATCH, evidenceWeights=OBJECTIVES, epochs=10 if full else 2,
                  seeds=[17, 29, 43] if full else [17], splitChecks=report,
                  selection="Maximize strict both-side dev candidate accuracy, then minimize dev reply CE, then earliest epoch.",
                  decision="Select scores above midpoint of best and none, descending score with recent ties, skip turns that do not fit.",
                  diagnostic="Chronological complete exchanges, 48 BPE including roles, greedy packed writer, 96 reply tokens.",
                  metrics="Micro turn precision/recall, exact set including none, strict both-raw pair pass, pending fails; intent separate.",
                  code={f.name: digest(f) for f in files},
                  data={f.name: digest(f) for s in ("train", "dev", "test") for f in sorted(out.glob(s + ".*jsonl"))},
                  python=platform.python_version(), torch=str(torch.__version__), device=str(device),
                  hardware=torch.cuda.get_device_name(device) if device.type == "cuda" else platform.processor())
    lock(out / "manifest.json", recipe)
    return recipe


def dataset(out, split, device):
    windows = rows(out / f"{split}.windows.jsonl")
    labels = list(update_support(windows, rows(out / f"{split}.labels.jsonl")))
    return data(windows, device, labels)


def epoch(model, source, pair_order, optimizer, weight):
    training = optimizer is not None
    model.train(training)
    totals = torch.zeros(3, dtype=torch.float64, device=source[0].device)
    indices = torch.stack((2 * pair_order, 2 * pair_order + 1), 1).flatten().to(totals.device)
    with torch.set_grad_enabled(training):
        for index in indices.split(BATCH * 2):
            ce, ev, wins = objectives(model, tuple(t.index_select(0, index) for t in source))
            if training:
                optimizer.zero_grad(set_to_none=True)
                (ce + weight * ev).backward()
                optimizer.step()
            n = len(index) // 2
            totals += torch.stack((ce.detach() * n, ev.detach() * n, wins))
    ce, ev, wins = totals.tolist()
    n = len(pair_order)
    return dict(replyCE=ce/n, evidenceBCE=ev/n, strictPairs=int(wins), pairs=n)


def parameter_hash(state):
    h = hashlib.sha256()
    for v in state.values():
        h.update(v.detach().cpu().contiguous().numpy().tobytes())
    return h.hexdigest()


def fit(out, recipe, train, dev, seed, arm, device):
    torch.manual_seed(seed)
    model = Selector().to(device)
    init = parameter_hash(model.state_dict())
    optimizer = torch.optim.AdamW(model.parameters(), lr=LR, fused=device.type == "cuda")
    run = f"{arm}-{seed}"
    path = out / (run + ".pt")
    signature = dict(run=run, init=init, protocol=digest(out / "manifest.json"))
    saved = dict(log=[], best=None)

    def restore():
        checkpoint = torch.load(path, map_location="cpu", weights_only=True)
        if checkpoint["signature"] != signature:
            raise ValueError(f"Checkpoint mismatch: {path}")
        model.load_state_dict(checkpoint["state"])
        optimizer.load_state_dict(checkpoint["optimizer"])
        return checkpoint

    if path.exists():
        saved = restore()
    n_train = len(train[0]) // 2
    n_dev = len(dev[0]) // 2
    weight = OBJECTIVES[arm]
    for number in range(len(saved["log"]) + 1, recipe["epochs"] + 1):
        started = time.monotonic()
        order = torch.randperm(n_train, generator=torch.Generator().manual_seed(seed * 100 + number))
        result = epoch(model, train, order, optimizer, weight)
        val = epoch(model, dev, torch.arange(n_dev), None, weight)
        log = dict(epoch=number, updates=number * ((n_train + BATCH - 1) // BATCH),
                   permutation=hashlib.sha256(order.numpy().tobytes()).hexdigest(),
                   train=result, dev=val, seconds=time.monotonic() - started)
        saved["log"].append(log)
        merit = (val["strictPairs"], -val["replyCE"], -number)
        if saved["best"] is None or merit > saved["best"]["merit"]:
            state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
            saved["best"] = dict(epoch=number, merit=merit, state=state, digest=parameter_hash(state))
        saved.update(signature=signature, state=model.state_dict(), optimizer=optimizer.state_dict())
        tmp = path.with_suffix(".pt.tmp")
        torch.save(saved, tmp)
        tmp.replace(path)
        print(run, number, "dev", val, flush=True)
    # Always reload optimizer and both states, including on a fresh smoke run.
    last_hash = parameter_hash(model.state_dict())
    saved = restore()
    assert last_hash == parameter_hash(model.state_dict())
    best = saved["best"]
    model.load_state_dict(best["state"])
    assert best["digest"] == parameter_hash(model.state_dict())
    summary = dict(**signature, log=saved["log"], last=last_hash, best=best["digest"],
                   bestEpoch=best["epoch"], parameters=sum(x.numel() for x in model.parameters()))
    dump(out / (run + ".json"), summary)
    return summary


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    group = ap.add_mutually_exclusive_group(required=True)
    group.add_argument("--smoke", action="store_true")
    group.add_argument("--full", action="store_true")
    ap.add_argument("--device", default="cpu", help="cpu (default), cuda, cuda:1, etc.")
    ap.add_argument("--out", type=Path, help="Dedicated resumable output directory")
    ap.add_argument("--stage", choices=["prepare", "fit", "all"], default="all")
    args = ap.parse_args()
    device = torch.device(args.device)
    torch.set_num_threads(2)
    torch.use_deterministic_algorithms(True)
    torch.backends.cuda.matmul.allow_tf32 = False
    mode = "full" if args.full else "smoke"
    out = (args.out or ROOT / "checks" / "selector" / mode).resolve()
    out.mkdir(exist_ok=True, parents=True)
    if (out / "manifest.json").exists():
        prev = json.loads((out / "manifest.json").read_text())
        if prev["run"] != mode or prev["device"] != str(device):
            raise ValueError("A different run occupies this directory. Use a separate --out.")
    recipe = protocol(out, args.full, device)
    if args.stage == "prepare":
        return
    train, dev = (dataset(out, s, device) for s in ["train", "dev"])
    summaries = []
    for seed in recipe["seeds"]:
        matched = [fit(out, recipe, train, dev, seed, arm, device) for arm in OBJECTIVES]
        def schedule(s):
            return s["init"], [(r["permutation"], r["updates"]) for r in s["log"]]
        assert schedule(matched[0]) == schedule(matched[1])
        summaries.extend(matched)
    print("Matched initial states, permutations and updates. Checkpoints reloaded.", flush=True)
    if args.stage == "all":
        from diagnostic import evaluate
        evaluate(out, summaries, device)


if __name__ == "__main__":
    main()
