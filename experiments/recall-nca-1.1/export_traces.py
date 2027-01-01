"""Record matched PyTorch checkpoints for the offline corner viewer."""
import json
from pathlib import Path
from statistics import mean
import sys

import torch

from corner import COLOURS, WORDS, cases
from trial import load_model

ROOT = Path(__file__).resolve().parent
PREVIOUS = ROOT.parent / "recall-nca-1.0"
SEEDS = tuple(range(1,11))
LABELS = {
    "v10":"1.0 · Corner",
    "single":"1.1 · One rule",
    "multi":"1.1 · Three rules",
    "dual1":"1.1 · Dual, one rule",
    "dual":"1.1 · Dual, three rules",
}


def checkpoint(name, seed):
    if name != "v10":
        return load_model("matched" if seed <= 3 else "confirm", name, seed)
    # The v1.0 token table includes an unknown token at position 0.
    sys.path.insert(0, str(PREVIOUS))
    try:
        from cells import NCA, Config
        from tasks import VOCAB
    finally:
        sys.path.pop(0)
    assert VOCAB[1:len(WORDS)+1] == WORDS
    stem = PREVIOUS/"runs/local_matched"/f"dual-{seed}"
    report = json.loads(stem.with_suffix(".json").read_text())
    net = NCA(Config(**report["config"]))
    assert net.cfg.corner and net.cfg.blanks == 7
    net.load_state_dict(torch.load(stem.with_suffix(".pt"), map_location="cpu", weights_only=True))
    return net.eval(), report


def describe(name, cfg):
    if name == "v10":
        return "Two fields average messages from four neighbours. Only the upper-left cell sees the input and only the lower-right cell supplies the answer."
    grids = "a processing field and a slower memory field" if cfg.dual else "a single processing field"
    return (f"This model has {grids}, with {cfg.width} channels per cell. "
            f"A separate {cfg.signal}-channel signal travels one hop per tick from north and west. "
            "The reader has no direct access to this signal.")


def select_examples(predictions, x, y):
    # Select illustrative failures deliberately. No scores are computed on this subset.
    starts = list(range(0, len(x), 2))
    wanted = ["will likes red bill likes gold", "will likes gold bill likes red"]
    selected = [next(i for i in starts if " ".join(WORDS[w] for w in x[i,:6]) == prompt)
                for prompt in wanted]
    for name, pred in predictions.items():
        if name == "v10":
            continue
        for i in starts:
            if i not in selected and y[i] != y[i+1] and (pred[i:i+2] != y[i:i+2]).any():
                selected.append(i)
                break
    selected += [next(i for i in starts if y[i] == y[i+1])]
    return selected


def rms(x):
    return x.square().mean(-1).sqrt()


def compact(arr):
    if arr is None:
        return None
    if isinstance(arr,list):
        return [compact(x) for x in arr]
    return float(f"{arr:.7g}")


def memory_scores():
    probes = json.loads((ROOT/"interventions.json").read_text())["slow_state"]
    rows = []
    for model in ("dual1","dual"):
        runs, shuffled = [], []
        for seed in SEEDS:
            group = "gradual_reset" if seed<=3 else "retention_confirm"
            record = ROOT/"runs"/group/f"{model}-{seed}.json"
            scores = json.loads(record.read_text())["scores"]
            study = probes[f"gradual_reset-{model}-{seed}"]
            assert abs(study["all"]-scores["clear6"]["accuracy"]) < 1e-6
            shuffled.append(study["permuted_contexts"])
            runs.append(scores)
        rates = [mean(r[k]["accuracy"] for r in runs) for k in ("test","clear6","clear12","clear24")]
        rows.append(dict(label=LABELS[model], values=rates+[mean(shuffled)]))
    return rows


def traces(model, x, old, cut):
    state = model.initial(len(x))
    records = [[] for _ in x]
    for tick, token in enumerate([*x.T, *([None]*7)], 1):
        if old:
            state, (gates, _) = model.step(token, state, cut=cut)
        else:
            state, gates = model.step(state, token, cut=cut)
        fast, slow, *signal = state
        logits = model.read(state)
        vector = torch.cat([s for s in state if s is not None], -1)
        diff = rms(vector[::2]-vector[1::2]).repeat_interleave(2,dim=0)
        # Flipping the queried name cannot change an unreachable cell.
        for i in range(16):
            if tick < 7+i//4+i%4 or (cut and i>0):
                assert not diff[:,i].any(), (tick,i)
        channels = dict(fast=rms(fast), slow=rms(slow) if slow is not None else None,
                        gates=gates, signal=rms(signal[0]) if signal else None,
                        prob=logits.softmax(-1), diff=diff)
        for i,record in enumerate(records):
            record.append({k:compact(v[i].tolist()) if v is not None else None for k,v in channels.items()})
    torch.testing.assert_close(logits, model(x, cut=cut))
    return records


@torch.no_grad()
def main():
    torch.set_num_threads(2)
    x, y = cases(True)
    models, predictions, nets = [], {}, {}
    for name, label in LABELS.items():
        old = name=="v10"
        scores = []
        seeds = SEEDS[:3] if old else SEEDS
        for seed in seeds:
            model, report = checkpoint(name,seed)
            test = report["scores"]["pilot" if old else "test"]
            cut = report["scores"]["no_neighbours" if old else "cut"]
            assert test["total"] == cut["total"] == len(x)
            scores.append((test["correct"]/len(x), test["paired"], cut["correct"]/len(x)))
            if seed == SEEDS[0]:
                nets[name] = model
                inputs = x+1 if old else x
                pred = model(inputs).argmax(-1)
                assert int((pred==y).sum()) == test["correct"]
                assert int((model(inputs,cut=True).argmax(-1)==y).sum()) == cut["correct"]
                predictions[name] = pred
        accuracy, paired, cut_accuracy = map(mean, zip(*scores))
        models.append(dict(id=name,label=label,description=describe(name,model.cfg),seed=SEEDS[0],
                           seeds=list(seeds),accuracy=accuracy,paired=paired,cutAccuracy=cut_accuracy,examples=[]))

    selected = select_examples(predictions,x,y)
    indices = [j for i in selected for j in (i,i+1)]
    for item in models:
        name = item["id"]
        old = name == "v10"
        inputs = x[indices] + int(old)
        normal, cut = [traces(nets[name],inputs,old,b) for b in (False,True)]
        for p,i in enumerate(selected):
            tokens, other = [[WORDS[t] for t in row] for row in x[i:i+2]]
            label = f"{tokens[0].title()} likes {tokens[2]} · {tokens[3].title()} likes {tokens[5]}"
            item["examples"].append(dict(label=label,tokens=tokens,otherTokens=other,
                answer=COLOURS[y[i]],otherAnswer=COLOURS[y[i+1]],
                frames=normal[2*p],otherFrames=normal[2*p+1],
                cutFrames=cut[2*p],cutOtherFrames=cut[2*p+1]))
    out = ROOT/"viewer/traces.js"
    payload = json.dumps(dict(models=models, memory=memory_scores()), separators=(",",":"),allow_nan=False)
    out.write_text("window.TRACES = "+payload+";\n",encoding="utf8")
    print(f"Recorded {len(models)} models on {len(selected)} paired contexts, {out.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
