"""Short-budget fact trials. Run 'python train.py --help' for options."""
import argparse
import json
import math
import platform
import statistics
import time
from dataclasses import asdict
from pathlib import Path
import torch
from torch.nn import functional as F
from cells import Config, NCA
from tasks import COLORS, ROOT, VOCAB, encode, curriculum


def build(name, opts):
    v = len(VOCAB)
    if name in ("gru", "transformer", "transformer2"):
        from baselines import GRU, Transformer
        if name == "transformer2":
            return Transformer(v, 16, 43, depth=2)
        return GRU(v, 28) if name == "gru" else Transformer(v, 24, 49)
    width, rules, dual = {"dual": (12, 3, True), "multi": (19, 3, False),
                          "single": (27, 1, False)}[name]
    return NCA(Config(v, width=opts.width if opts.width is not None else width,
                      rules=opts.rules if opts.rules is not None else rules, dual=dual,
                      size=opts.size, steps=opts.propagate, neighbours=opts.neighbours,
                      coarse=opts.coarse, rate=opts.rate, independent=opts.independent,
                      corner=opts.corner, blanks=opts.blanks))


def batch(rows, device):
    return (torch.tensor([encode(r["text"]) for r in rows], device=device),
            torch.tensor([COLORS.index(r["answer"]) for r in rows], device=device))


def sync(device):
    if device.type == "cuda":
        torch.cuda.synchronize(device)


def loss_fn(model, x, y, robust=False, query_length=2, cycles=1):
    if not robust:
        return F.cross_entropy(model(x), y)
    # First half is uninterrupted. In the second half the fast grid is
    # cleared and only the damaged, sleeping slow state can carry context.
    def disturb(state):
        fast, slow = state
        a, b = slow.chunk(2)
        keep = torch.rand_like(b[:, :, :1]) >= .25
        _, repaired = model.sleep((None, b*keep), cycles)
        return (torch.cat((fast[:len(a)], torch.zeros_like(fast[len(a):]))),
                torch.cat((a, repaired)))
    query = x.size(1) - query_length
    return F.cross_entropy(model(x, intervene=(query, disturb)), y)


def train_block(model, opt, dataset, indices, robust, capture, objective=loss_fn, **loss_options):
    # Fixed-shape CUDA graphs amortise launch costs for many tiny updates.
    # Warmup iterations use real minibatches and count towards the budget.
    x, y = dataset
    device = x.device
    total = len(indices)
    first = 0
    trace = []
    static_ids = indices[0].clone()

    def update():
        opt.zero_grad(set_to_none=True)
        loss = objective(model, x[static_ids], y[static_ids], robust, **loss_options)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.)
        opt.step()
        return loss.detach()

    graph = None
    for i in range(total):
        static_ids.copy_(indices[i])
        if capture and i == 5:
            graph = torch.cuda.CUDAGraph()
            with torch.cuda.graph(graph, stream=torch.cuda.current_stream()):
                captured_loss = update()
            first = i
        if graph is not None:
            graph.replay()
            loss = captured_loss
        else:
            loss = update()
        if i in (0, total-1, first) or (i+1) % 100 == 0:
            trace.append([i+1, loss.clone()])
    return [[i, float(val)] for i, val in trace]


@torch.no_grad()
def evaluate(model, test, train, device):
    model.eval()
    scores = {}
    def score(key, x, y, **kw):
        # Batch chunks bound the memory of optional larger-grid probes.
        out = torch.cat([model(chunk, **kw) for chunk in x.split(64)])
        if not torch.isfinite(out).all():
            raise FloatingPointError(key)
        pred = out.argmax(-1)
        ok = pred == y
        scores[key] = dict(accuracy=float(ok.float().mean()), correct=int(ok.sum()),
                           total=len(y), nll=float(F.cross_entropy(out, y)))
        return pred

    x, y = batch(test["pilot"], device)
    p = score("pilot", x, y)
    mask = x[:, 2] != x[:, 5]
    paired = lambda ok: int(ok[mask].view(-1, 2).all(1).sum())
    scores["pilot"].update(paired=paired(p == y)/96, first=float((p[::2]==y[::2]).float().mean()),
                           second=float((p[1::2]==y[1::2]).float().mean()),
                           distinct=float((p[mask]==y[mask]).float().mean()),
                           changed=float((p[mask][::2]!=p[mask][1::2]).float().mean()))
    score("train", *batch(train["pilot"], device))
    for key, rows in test.items():
        if key == "pilot":
            continue
        xx, yy = batch(rows, device)
        pp = score(key, xx, yy)
        if key == "swap":
            scores[key]["all_four"] = paired((pp == yy) & (p == y))/96
    if isinstance(model, NCA):
        score("no_neighbours", x, y, cut=True)
        score("uniform", x, y, uniform=True)
        if model.cfg.dual:
            score("no_memory", x, y, no_memory=True)
            n = model.slow.size**2
            order = torch.rand(len(x)//2, n, generator=torch.Generator().manual_seed(117)).argsort(1)
            ranks = order.repeat_interleave(2, dim=0).to(device)
            # Identical erasure for both questions. Reset the fast grid so
            # that a fast bypass cannot masquerade as memory recovery.
            for key, fraction, cycles in (("retained", 0, 0), ("sleep", 0, 1),
                                          ("damage", .25, 0), ("repair", .25, 1),
                                          ("sleep4", .25, 4), ("erased", 1, 1)):
                guesses = []
                for xx, rank in zip(x.split(64), ranks.split(64)):
                    def lesion(state):
                        fast, slow = state
                        keep = rank >= round(n*fraction)
                        return model.sleep((torch.zeros_like(fast), slow*keep.unsqueeze(-1)), cycles)
                    guesses.append(model(xx, intervene=(6, lesion)))
                logits = torch.cat(guesses)
                ok = logits.argmax(-1) == y
                scores[key] = dict(accuracy=float(ok.float().mean()), correct=int(ok.sum()), total=len(y),
                                   paired=paired(ok)/96, nll=float(F.cross_entropy(logits, y)))
    # Latency for one eight-token prompt, separate from batched throughput.
    for _ in range(4):
        model(x[:1])
    sync(device)
    samples = []
    for _ in range(3):
        t0 = time.perf_counter()
        for _ in range(10):
            model(x[:1])
        sync(device)
        samples.append((time.perf_counter()-t0)/10)
    return scores, statistics.median(samples)


def trial(name, seed, options, folder, device):
    torch.manual_seed(seed)
    model = build(name, options).to(device)
    nca = isinstance(model, NCA)
    capture = device.type == "cuda" and not options.eager and name != "gru"
    if options.robust and not (nca and model.cfg.dual and options.batch % 2 == 0):
        raise ValueError("--robust requires dual with even batch size")
    opt = torch.optim.AdamW(model.parameters(), lr=options.lr, weight_decay=.001,
                            capturable=capture, fused=device.type == "cuda")
    train, test = curriculum(False), curriculum(True)
    stages = options.schedule.split(",")
    if not set(stages) <= {"one","identity","pilot","triple","correction","delay","hop","repeat","paths"}:
        raise ValueError("Unknown training stage or reserved test condition")
    rng = torch.Generator().manual_seed(seed + 2000)
    trace, tokens = [], 0
    if device.type == "cuda":
        torch.cuda.reset_peak_memory_stats(device)
    sync(device)
    start = time.perf_counter()
    for key in stages:
        dataset = batch(train[key], device)
        ids = torch.randint(len(train[key]), (options.updates, options.batch), generator=rng).to(device)
        tokens += ids.numel()*dataset[0].size(1)
        block = train_block(model, opt, dataset, ids, options.robust, capture,
                            query_length=len(train[key][0]["path"]),
                            cycles=0 if options.no_rest else 1)
        if not all(math.isfinite(loss) for _, loss in block):
            raise FloatingPointError(block)
        trace.append(dict(task=key, loss=block))
    sync(device)
    elapsed = time.perf_counter()-start
    count = int(opt.state[next(model.parameters())]["step"].item())
    assert count == options.updates * len(stages), count
    peak = torch.cuda.max_memory_allocated(device) if device.type == "cuda" else None
    scores, latency = evaluate(model, test, train, device)
    basename = f"{name}-{seed}"
    info = dict(model=name, seed=seed, params=sum(p.numel() for p in model.parameters()),
                config=asdict(model.cfg) if nca else None,
                options=vars(options), device=str(device),
                gpu=torch.cuda.get_device_name(device) if device.type=="cuda" else None,
                python=platform.python_version(), torch=str(torch.__version__),
                cuda=torch.version.cuda, graph=capture, updates=count, tokens=tokens,
                train_seconds=elapsed, train_tps=tokens/elapsed, latency_ms=1000*latency,
                infer_tps=8/latency, peak_allocated_bytes=peak, scores=scores, trace=trace)
    torch.save({k: v.detach().cpu() for k,v in model.state_dict().items()}, folder/(basename+".pt"))
    (folder/(basename+".json")).write_text(json.dumps(info, indent=2)+"\n")
    print(basename, f"{elapsed:.2f}s", trace[-1]["loss"][-1],
          {k: round(v["accuracy"], 3) for k,v in scores.items()}, flush=True)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out", required=True, help="New run directory under runs/")
    p.add_argument("--models", default="dual,multi,single,gru,transformer")
    p.add_argument("--seeds", default="1,2,3")
    p.add_argument("--updates", type=int, default=300, help="Per stage")
    p.add_argument("--schedule", default="pilot")
    p.add_argument("--batch", type=int, default=64)
    p.add_argument("--lr", type=float, default=.008)
    p.add_argument("--device", default="cuda:0" if torch.cuda.is_available() else "cpu")
    p.add_argument("--size", type=int, default=4)
    p.add_argument("--propagate", type=int, default=1)
    p.add_argument("--neighbours", type=int, default=4)
    p.add_argument("--rate", type=float, default=.5)
    p.add_argument("--width", type=int)
    p.add_argument("--rules", type=int)
    p.add_argument("--coarse", action="store_true")
    p.add_argument("--corner", action="store_true", help="Inject at top left, read at bottom right")
    p.add_argument("--blanks", type=int, default=0, help="Silent steps after the last token")
    p.add_argument("--robust", action="store_true")
    p.add_argument("--independent", action="store_true", help="Train with all neighbour inputs clamped to zero")
    p.add_argument("--no-rest", action="store_true", help="Omit sleep from interruption training")
    p.add_argument("--eager", action="store_true")
    args = p.parse_args()
    if args.updates < 1 or args.batch < 1 or args.lr <= 0:
        p.error("Updates, batch and learning rate must be positive")
    if args.robust and (args.models != "dual" or args.batch % 2):
        p.error("--robust requires --models dual and an even batch size")
    if (args.corner or args.blanks) and set(args.models.split(",")) - {"single","multi","dual"}:
        p.error("Corner and blank tick settings require cellular models")
    if args.independent and (args.robust or args.coarse or set(args.models.split(",")) - {"single","multi","dual"}):
        p.error("Use --independent with equal-size cellular models and no interruption")
    if args.no_rest and not args.robust:
        p.error("--no-rest requires --robust")
    if Path(args.out).name != args.out or args.out in (".", ".."):
        p.error("Use a new directory name")
    folder = ROOT / "runs" / args.out
    folder.mkdir(parents=True, exist_ok=False)
    torch.set_num_threads(2)
    device = torch.device(args.device)
    if device.type == "cuda":
        torch.cuda.set_device(device)
        # Dedicated stream is required for graph capture.
        torch.cuda.set_stream(torch.cuda.Stream(device=device))
    for seed in dict.fromkeys(map(int, args.seeds.split(","))):
        for name in dict.fromkeys(args.models.split(",")):
            trial(name, seed, args, folder, device)


if __name__ == "__main__":
    main()
