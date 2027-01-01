"""Paired tests of distributed slow state after removing the fast-state bypass."""
import argparse
import json
import statistics
from pathlib import Path
import torch
from cells import NCA, Config
from tasks import ROOT, probes
from train import batch


def load(family, seed, device):
    stem = ROOT / "runs" / family / f"dual-{seed}"
    model = NCA(Config(**json.loads(stem.with_suffix(".json").read_text())["config"]))
    model.load_state_dict(torch.load(stem.with_suffix(".pt"), map_location="cpu", weights_only=True))
    return model.eval().to(device)


@torch.no_grad()
def score(model, inputs, repeats):
    x, y = inputs
    prefix = model.initial(len(x))
    for ids in x[:, :6].T:
        prefix, _ = model.step(ids, prefix)
    size = prefix[1].size(1)
    # Both questions share a lesion. All runs, architectures and doses use
    # the same site ordering. Different masks are repeated observations.
    random = torch.Generator().manual_seed(330)
    order = torch.rand(repeats, len(x)//2, size, generator=random).argsort(2)
    rank = order.repeat_interleave(2, 1).flatten(0, 1).to(x.device)
    query, labels = x[:, 6:].repeat(repeats, 1), y.repeat(repeats)
    memory = prefix[1].repeat(repeats, 1, 1)
    clear = torch.zeros_like(memory)

    def ask(m):
        logits = model(query, state=(clear, m))
        return logits.argmax(-1) == labels

    def summary(ok):
        trials = ok.reshape(repeats, len(x))
        per_mask = trials.float().mean(1)
        return dict(accuracy=float(per_mask.mean()), mask_sd=float(per_mask.std()),
                    correct=int(ok.sum()), total=ok.numel())

    rows = {}
    for sites in (0, 1, 4, 8, 12, 15, 16):
        damaged = memory * (rank >= sites).unsqueeze(-1)
        awake = ask(damaged)
        after = model.sleep((clear, damaged))[1]
        asleep = ask(after)
        rows[str(sites)] = dict(awake=summary(awake), sleep=summary(asleep),
                                rescued=int((~awake & asleep).sum()), spoiled=int((awake & ~asleep).sum()))
    # Permute entire memories across examples without changing the queries.
    contexts = torch.rand(repeats, len(x)//2, generator=random).argsort(1)
    ids = (contexts.unsqueeze(-1)*2 + torch.arange(2)).to(x.device)
    shuffled = ask(prefix[1][ids.flatten()])
    # Spatial shuffling preserves every vector and also their global mean.
    permuted = ask(memory.gather(1, rank.unsqueeze(-1).expand_as(memory)))
    return dict(erased_sites=rows, shuffled_context=summary(shuffled), permuted_cells=summary(permuted))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--device", default="cuda:0" if torch.cuda.is_available() else "cpu")
    p.add_argument("--repeats", type=int, default=10)
    p.add_argument("--out", default="memory.json")
    args = p.parse_args()
    if args.repeats < 2 or Path(args.out).name != args.out:
        p.error("Choose >=2 repeats and a new filename in runs")
    torch.set_num_threads(2)
    data = batch(probes()["pilot"], torch.device(args.device))
    summary = {}
    for family in ("matched", "interrupted", "unrested", "independent"):
        rows = [score(load(family, seed, args.device), data, args.repeats) for seed in (1,2,3)]
        summary[family] = rows
        for n in ("0", "1", "4", "8", "12", "15", "16"):
            print(family, n, *(round(statistics.mean(row["erased_sites"][n][k]["accuracy"]
                                                      for row in rows),4) for k in ("awake", "sleep")))
    with (ROOT / "runs" / args.out).open("x") as fp:
        json.dump(dict(repeats=args.repeats, results=summary), fp, indent=2)


if __name__ == "__main__":
    main()
