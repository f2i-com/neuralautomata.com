"""CPU-only diagnosis of the frozen 1.0 corner and broadcast checkpoints."""
import argparse
from dataclasses import replace
import hashlib
import json
import math
import os
from pathlib import Path
import sys

os.environ["CUDA_VISIBLE_DEVICES"] = ""
sys.dont_write_bytecode = True

import torch
from torch.nn import functional as F


HERE = Path(__file__).resolve().parent
RESULT = HERE / "findings.json"
SEEDS = (1, 2, 3)


def total_variation(left, right):
    return float((left.softmax(-1)-right.softmax(-1)).abs().sum(-1).mean() / 2)


def decisions(z, y):
    """The two adjacent inputs have identical facts, then distinct questions."""
    top = z.argmax(-1)
    pred = top.view(-1, 2)
    label = y.view(-1, 2)
    diff = label[:, 0] != label[:, 1]
    n = int(diff.sum())
    p = pred[diff]
    t = label[diff]
    assert n == 96 and len(y) == 240
    both = z.view(-1, 2, 4)[diff]
    a, b = both.gather(2, t[:, None, :].expand(-1, 2, -1)).unbind(-1)
    first, second = (a-b).unbind(-1)
    response = (first-second)/2
    bias = (first+second)/2
    two = both.topk(2).indices.sort(-1).values
    return dict(correct=int((top == y).sum()),
                paired=int((p == t).all(1).sum()),
                switched=int((p[:, 0] != p[:, 1]).sum()),
                picked_first_colour=int((p == t[:, :1]).sum()),
                picked_second_colour=int((p == t[:, 1:]).sum()),
                both_colours_top_two=int((two == t.sort(-1).values[:, None, :]).all(-1).sum()),
                query_tv=total_variation(*both.unbind(1)),
                positive_response=int((response > 1e-6).sum()),
                mean_abs_response=float(response.abs().mean()),
                mean_abs_bias=float(bias.abs().mean()))


def token_gradients(model, x, y):
    """Logit sensitivity before cross-entropy, per occurrence, no weight update."""
    distinct = y.view(-1, 2).diff(dim=1).ne(0).flatten().repeat_interleave(2)
    activations = []
    hook = model.embed.register_forward_hook(lambda module, args, out: activations.append(out))
    try:
        logits = model(x[distinct])
        targets = y[distinct].view(-1, 2).repeat_interleave(2, 0)
        a, b = logits.gather(1, targets).unbind(-1)
        # Samples are independent, so differentiating the sum keeps each
        # row's own gradient. A repeated name does not pool its occurrences.
        gradients = torch.autograd.grad((a-b).sum(), activations)
        return [float(g.norm(dim=1).mean()) for g in gradients]
    finally:
        hook.remove()


def targets(x, y):
    # Each of the five folds is a perfect matching on six names. For the
    # finite indices 0..4, multiplication by 3 equals division by 2 mod 5.
    a, b, q = x[:, 0]-1, x[:, 3]-1, x[:, 6]-1
    fold = torch.where(a == 5, b, torch.where(b == 5, a, 3*(a+b) % 5))
    fields = dict(first_name=(a, 6), second_name=(b, 6), query_name=(q, 6),
                  first_colour=(x[:, 2]-7, 4), second_colour=(x[:, 5]-7, 4),
                  query_is_first=((a == q).long(), 2), answer=(y, 4))
    assert torch.equal(fold[::2], fold[1::2])
    for idx in range(5):
        held = fold == idx
        assert int(held.sum()) == 192
        for label, k in fields.values():
            assert (label[held].bincount(minlength=k) == 192//k).all()
    enc = torch.cat([F.one_hot(value, count) for value, count in fields.values()], 1)
    return fold, enc.double(), {key: v[1] for key, v in fields.items()}


def probe_readout(features, folds, quadratic):
    """Cross-fit a diagnostic decoder. Never call it inside the NCA."""
    group, t, sizes = folds
    z = torch.zeros_like(t)
    for k in range(5):
        hold = group == k
        x = features.double()
        x = (x-x[~hold].mean(0))/x[~hold].std(0).clamp_min(1e-4)
        if quadratic:
            u, v = torch.triu_indices(x.shape[1], x.shape[1])
            x = torch.cat((x, x[:, u]*x[:, v]), 1)
        x = torch.cat((x, torch.ones_like(x[:, :1])), 1)
        f = x[~hold]
        reg = .001*len(f)*torch.eye(x.size(1), dtype=x.dtype)
        weights = torch.linalg.solve(f.T @ f + reg, f.T @ t[~hold])
        z[hold] = x[hold] @ weights
    guess = z.split(list(sizes.values()), 1)
    label = t.split(list(sizes.values()), 1)
    return {key: int((p.argmax(-1) == y.argmax(-1)).sum()) for key, p, y in zip(sizes, guess, label)}


@torch.no_grad()
def trace(model, full, y, folds, expected):
    """All 960 prompts for the auxiliary probes, only 240 for model metrics."""
    corner = model.cfg.corner
    state = model.initial(len(full))
    distance = torch.tensor([j//4 + j%4 for j in range(16)])
    distinct = y[::2] != y[1::2]
    history, decoders = [], {}
    final = 8 + model.cfg.blanks
    for tick in range(1, 26 if corner else 9):
        state, _ = model.step(full[:, tick-1] if tick <= 8 else None, state)
        if tick < 7:
            continue
        h = torch.cat(state, -1)
        held = h[-240:]
        delta = (held[::2]-held[1::2])[distinct]
        if corner:
            assert not torch.count_nonzero(delta[:, distance > tick-7]), "Signal outran the local rule"
        rms = [float(delta[:, distance == d].square().mean().sqrt()) for d in range(7)]
        logits = model.read(state)[-240:]
        history.append(dict(tick=tick, query_rms_by_distance=rms, **decisions(logits, y)))
        if tick == final:
            assert history[-1]["correct"] == expected
            assert torch.allclose(logits, model(full[-240:]), atol=2e-5, rtol=1e-5)
        if tick == 7 or tick == final:
            key = "source_at_query" if tick == 7 else "reader_at_output"
            feat = h[:, 0] if tick == 7 else h[:, -1] if corner else h.mean(1)
            decoders[key] = {kind: probe_readout(feat, folds, kind == "quadratic")
                             for kind in ("linear", "quadratic")}
    return history, decoders


@torch.no_grad()
def interventions(model, x, y):
    z = model(x)
    results = {}
    # Both name and colour swaps invert the label. Doing both reverses
    # statement order, preserving the queried binding. All remain held out.
    distinct = y[::2].ne(y[1::2]).repeat_interleave(2)
    labels = y.view(-1, 2).flip(1).flatten()
    for name, dest, src in (("swap_fact_names", [0, 3], [3, 0]),
                            ("swap_colours", [2, 5], [5, 2]),
                            ("swap_fact_order", [0, 3, 2, 5], [3, 0, 5, 2])):
        changed = x.clone()
        changed[:, dest] = x[:, src]
        alt = model(changed)[distinct]
        control = z[distinct]
        target = y if name == "swap_fact_order" else labels
        results[name] = dict(changed=int((alt.argmax(1) != control.argmax(1)).sum()),
                             tv=total_variation(alt, control),
                             consistent_correct=int(((alt.argmax(1) == target[distinct]) &
                                                     (control.argmax(1) == y[distinct])).sum()))
    for name, skip in (("omit_query", (6,)), ("omit_fact_names", (0, 3)), ("omit_names", (0, 3, 6))):
        state = model.initial(len(x))
        for i in range(x.size(1) + model.cfg.blanks):
            ids = None if i in skip or i >= x.size(1) else x[:, i]
            state, _ = model.step(ids, state)
        zz = model.read(state)
        results[name] = dict(correct=int((zz.argmax(1) == y).sum()), tv=total_variation(zz, z),
                             changed=int((zz.argmax(1) != z.argmax(1)).sum()))
    for name, pos in (("change_first_colour", 2), ("change_second_colour", 5)):
        # Enumerate the three different replacements, holding the other
        # seven inputs fixed. These leave the holdout, so report influence only.
        xx = x.repeat(3, 1)
        offsets = torch.arange(1, 4).repeat_interleave(len(x))
        xx[:, pos] = 7 + (xx[:, pos]-7 + offsets) % 4
        results[name] = dict(tv=total_variation(model(xx), z.repeat(3, 1)))
    if model.cfg.corner:
        fast, slow = model.fast.adj, model.slow.adj
        columns = torch.arange(16) % 4
        same_side = (columns[:, None] < 2) == (columns[None, :] < 2)
        try:
            for key, block_f, block_s in (("wall_fast", True, False), ("wall_slow", False, True),
                                         ("wall_both", True, True)):
                model.fast.adj = fast*same_side if block_f else fast
                model.slow.adj = slow*same_side if block_s else slow
                state = model.initial(len(x))
                for i in range(x.size(1) + model.cfg.blanks):
                    state, _ = model.step(x[:, i] if i < x.size(1) else None, state)
                    if block_f and block_s:
                        right = torch.cat(state, -1)[:, columns >= 2]
                        assert (right == right[:1]).all(), "A path bypassed the wall"
                output = model.read(state)
                results[key] = decisions(output, y)
        finally:
            model.fast.adj, model.slow.adj = fast, slow
    return results


def run(source):
    sys.path.insert(0, str(source))
    from cells import Config, NCA
    from tasks import COLORS, VOCAB, encode, probes
    assert VOCAB[1:11] == "will bill maya tess luca noor red blue green gold".split()
    rows = probes(False)["pilot"] + probes(True)["pilot"]
    full = torch.tensor([encode(r["text"]) for r in rows])
    labels = torch.tensor([COLORS.index(r["answer"]) for r in rows])
    folds = targets(full, labels)
    x, y = full[-240:], labels[-240:]
    results = []
    torch.set_num_threads(2)
    for seed in SEEDS:
        for family in ("local_matched", "matched"):
            path = source / "runs" / family / f"dual-{seed}.pt"
            log = json.loads(path.with_suffix(".json").read_text(encoding="utf8"))
            cfg = Config(**log["config"])
            assert cfg.corner == (family == "local_matched")
            assert cfg.size == 4 and cfg.neighbours == 4 and cfg.steps == 1
            torch.manual_seed(seed)
            model = NCA(cfg).eval()
            initial = token_gradients(model, x, y)
            if cfg.corner:
                control = NCA(replace(cfg, corner=False)).eval()
                control.load_state_dict(model.state_dict())
                same_horizon = token_gradients(control, x, y)
            else:
                same_horizon = None
            model.load_state_dict(torch.load(path, map_location="cpu", weights_only=True))
            history, decoded = trace(model, full, y, folds, log["scores"]["pilot"]["correct"])
            tests = interventions(model, x, y)
            if cfg.corner:
                first = next(row["tick"] for row in history if row["query_rms_by_distance"][6] > 0)
                assert first == 13 and tests["wall_both"]["correct"] == 60
            final = history[8 + cfg.blanks-7]
            print(family, seed, "correct", final["correct"], "switched", final["switched"],
                  "paired", final["paired"], "query TV", round(final["query_tv"], 6), flush=True)
            results.append(dict(family=family, seed=seed, sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                                initial_gradient=initial, initial_broadcast_15_ticks=same_horizon,
                                trained_gradient=token_gradients(model, x, y),
                                history=history, decoders=decoded, interventions=tests))
    return results


def compare(result, reference):
    if isinstance(result, dict):
        assert result.keys() == reference.keys()
        for k in result:
            compare(result[k], reference[k])
    elif isinstance(result, list):
        assert len(result) == len(reference)
        for a, b in zip(result, reference):
            compare(a, b)
    elif isinstance(result, float):
        assert math.isclose(result, reference, rel_tol=.001, abs_tol=1e-11), (result, reference)
    else:
        assert result == reference, (result, reference)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--v1", type=Path, default=HERE.parents[1]/"recall-nca-1.0")
    parser.add_argument("--write", action="store_true", help="Regenerate this folder's findings.json")
    args = parser.parse_args()
    result = run(args.v1.resolve())
    if args.write:
        RESULT.write_text(json.dumps(result, indent=2, allow_nan=False)+"\n", encoding="utf8")
    else:
        compare(result, json.loads(RESULT.read_text(encoding="utf8")))
        print("Six checkpoint traces agree with findings.json")
