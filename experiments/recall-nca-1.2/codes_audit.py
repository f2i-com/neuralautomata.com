"""Exhaustive eight-bit code substitutions at the standard zero-delay readout.

Only for shared-lane models trained without resets. Each of the 32,640 distinct unordered code
pairs is tried in both orders with every colour assignment and question. The
256 same-code controls are separate. This test changes *inputs*, not weights.
Run python -B codes_audit.py --write to regenerate code_distance.csv.
"""
import argparse
import csv
import json
from collections import defaultdict
from itertools import combinations, product
from pathlib import Path

import torch

from binding import load_model

ROOT = Path(__file__).resolve().parent


def universe():
    # A pair's sufficient statistic is its four counts of (0,0), (0,1),
    # (1,0), (1,1). Retain each pair's index so frequent types weigh more.
    book = torch.tensor(list(product(range(2), repeat=8)))
    a, b = torch.triu_indices(256, 256)
    pattern = 2*book[a] + book[b]
    counts = torch.stack([(pattern == i).sum(1) for i in range(4)], 1)
    kinds, index = counts.unique(dim=0, return_inverse=True)
    distance = counts[:, 1:3].sum(1)
    if len(distance) != 32896 or int((distance == 0).sum()) != 256:
        raise ValueError("Incomplete code enumeration")
    return book, a, b, kinds, index, distance


# The first 24 rows cover six distinct-colour combinations with both
# assignments and both queries. The final eight cover identical colours.
COLOURS = [(u, v) for i, j in combinations(range(4), 2) for u, v in ((i, j), (j, i))]
COLOURS += [(i, i) for i in range(4)]


def words(a, b, offset):
    return [[a, offset+4, c+offset, b, offset+4, d+offset, q, offset+4]
            for c, d in COLOURS for q in (a, b)]


def aggregate(model, kinds):
    # 4 binary histories x 32 questions, including indistinguishable names.
    batch = [words(a, b, 2) for a, b in product(range(2), repeat=2)]
    basis = model.core(torch.tensor(batch).flatten(0, 1)).reshape(4, 32*4)
    if not torch.isfinite(basis).all():
        raise ValueError("Non-finite single-lane prediction")
    orders = torch.stack([kinds, kinds[:, [0, 2, 1, 3]]], dim=1)
    # Sum in float64 so reassociation of the eight logits has little effect.
    return (orders.double() @ basis.double() / 8).reshape(-1, 2, 32, 4)


def direct_check(model, universe_data, logits):
    book, a, b, _, index, distance = universe_data
    # Check the actual eight-lane model on 64 prompts at each distance,
    # including five four-ones pair compositions and the all-zero collision.
    # Batch three pairs at a time by assigning them to the six name IDs.
    sample = []
    for d in range(9):
        ids = torch.where(distance == d)[0]
        sample.append(int(ids[len(ids)//2]))
    balanced = (book[a].sum(1) == 4) & (book[b].sum(1) == 4)
    for d in range(0, 9, 2):
        sample.append(int(torch.where((distance == d) & balanced)[0][0]))
    sample.append(0)
    worst = 0.
    x = torch.tensor([words(i+j, i+1-j, 6) for i in (0, 2, 4)
                      for j in (0, 1)]).flatten(0, 1)
    for start in range(0, len(sample), 3):
        ids = sample[start:start+3]
        table = model.alphabet.clone()
        table[:6] = book[torch.stack((a[ids], b[ids]), dim=1).flatten()]
        direct = model(x, alphabet=table).reshape(3, 2, 32, 4).double()
        expected = logits[index[ids]]
        worst = max(worst, float((direct-expected).abs().max()))
        torch.testing.assert_close(direct, expected, rtol=1e-5, atol=1e-5)
        if not torch.equal(direct.argmax(-1), expected.argmax(-1)):
            raise ValueError("Direct and aggregated labels disagree")
    return worst


@torch.inference_mode()
def audit(model, domain):
    book, a, b, kinds, index, distance = domain
    logits = aggregate(model, kinds)
    error = direct_check(model, domain, logits)
    # Because both orders are scored, n01 and n10 can trade places without
    # creating a new test. Report how many compositions actually differ.
    unordered = kinds.clone()
    unordered[:, 1:3] = unordered[:, 1:3].sort(1).values
    types = unordered.unique(dim=0, return_inverse=True)[1][index]
    truth = torch.tensor(COLOURS).flatten()
    ok = logits.argmax(-1) == truth
    correct = ok.sum((1, 2))[index]
    eight = ok[:, :, :24].reshape(-1, 2, 6, 4).all(3).all(1).sum(1)[index]
    top = logits.topk(2, dim=-1).values
    margin = (top[..., 0] - top[..., 1]).amin((1, 2))[index]

    seen = (book[:, None] == model.alphabet[None, :6]).all(2).any(1)
    if int(seen.sum()) != 6:
        raise ValueError("Expected six distinct codes used in training")
    novel = ~seen[a] & ~seen[b]
    w = book.sum(1)
    balanced = (w[a] == 4) & (w[b] == 4)
    scopes = {"distinct": distance > 0, "novel": novel & (distance > 0),
              "equal_weight": (w[a] == w[b]) & (distance > 0),
              "balanced": balanced & (distance > 0),
              "balanced_novel": balanced & novel & (distance > 0),
              "collision": distance == 0}
    for scope, mask in scopes.items():
        for d in ["all", *distance[mask].unique().tolist()]:
            if scope == "collision" and d == "all":
                continue
            subset = mask if d == "all" else mask & (distance == d)
            hits = correct[subset]
            yield (scope, d), (
                len(hits), len(types[subset].unique()), int(hits.sum()), int(eight[subset].sum()),
                int((hits == 64).sum()), int(hits.min()), float(margin[subset].min()), error)


def summarize(groups):
    for (group, model, scope, distance), trials in groups.items():
        n, types, count, eight, perfect, worst, margin, error = zip(*trials)
        total = sum(n)
        yield dict(group=group, model=model, scope=scope, distance=distance,
                   checkpoints=len(n), pairs_per_checkpoint=total//len(n),
                   compositions_per_checkpoint=sum(types)/len(n),
                   accuracy=sum(count)/(64*total), all_eight=sum(eight)/(6*total),
                   perfect_pairs=sum(perfect)/total, worst_pair=min(worst)/64,
                   min_logit_gap=min(margin), max_direct_error=max(error))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--runs", type=Path, default=ROOT/"runs")
    p.add_argument("--write", action="store_true")
    args = p.parse_args()
    torch.set_num_threads(4)
    domain = universe()
    groups = defaultdict(list)
    for path in sorted(args.runs.rglob("*.pt")):
        meta = json.loads(path.with_suffix(".json").read_text(encoding="utf8"))
        if meta["options"]["interrupt"]:
            continue
        model = load_model(path)
        if model.shared:
            for (scope, distance), stats in audit(model, domain):
                groups[path.parent.name, model.kind, scope, distance].append(stats)
    if not groups:
        raise ValueError("No shared-lane checkpoints")
    rows = list(summarize(groups))
    if args.write:
        with (ROOT/"code_distance.csv").open("w", newline="", encoding="utf8") as f:
            writer = csv.DictWriter(f, fieldnames=rows[0].keys())
            writer.writeheader()
            writer.writerows(rows)
    for r in rows:
        if r["scope"] in ("distinct", "collision") or r["distance"] == "all":
            print(f"{r['group']}/{r['model']}  n={r['checkpoints']}  {r['scope']}"
                  f"  d={r['distance']}  accuracy {r['accuracy']:.2%}"
                  f"  perfect pairs {r['perfect_pairs']:.2%}")


if __name__ == "__main__":
    main()
