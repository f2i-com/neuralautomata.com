"""Stages 7–9. Grow a fact checkpoint into a small autoregressive word model."""
import argparse
from dataclasses import asdict
import json
import math
from pathlib import Path
import re
import time

import torch
from torch.nn import functional as F

from cells import Config, NCA
from tasks import COLORS, ROOT, VOCAB, probes
from train import sync, train_block


def tokens(text):
    return re.findall(r"[a-z]+|[.?!,:]", text.lower())


def lessons(heldout, extra=None):
    groups = {"completion": [], "reading": [], "chat": []}
    for r in probes(heldout)["pilot"]:
        (x, _, a), (y, _, b) = r["facts"]
        q, answer = r["path"][0], r["answer"]
        groups["completion"].append(("", f"{x} likes {a}. {y} likes {b}. {q} likes {answer}."))
        passage = f"{x} chose a {a} kite. {y} chose a {b} kite."
        groups["reading"].append((f"{passage} what colour did {q} choose?", answer))
        if heldout:
            groups.setdefault("paraphrase", []).append((
                f"{x} chose a {a} kite. {y} chose a {b} kite. {q} chose what colour?", answer))
        groups["chat"].append((f"user: {x} likes {a}. {y} likes {b}. what does {q} like? assistant:",
                               f"{q} likes {answer}."))
    # Small authored dialogues. Unrestricted next-token decoder, tiny vocabulary.
    topics = [
        ("hello", "hello. how are you?"),
        ("how are you?", "i am fine. how are you?"),
        ("what do you like?", "i like to draw kites."),
        ("where can we go?", "we can walk to the park."),
        ("what can we do at the park?", "we can fly a kite."),
        ("can we draw?", "yes. what colour do you like?"),
        ("how do you make green?", "mix blue and yellow."),
        ("tell me a story", "a gold kite flew over the park."),
        ("thank you", "you are welcome."),
        ("goodbye", "see you at the park."),
        ("hello. how are you?", "i am fine."),
        ("i like to draw. what do you like?", "i like to draw kites."),
        ("can we go to the park?", "yes. we can fly a kite."),
        ("what can we draw?", "we can draw a gold kite."),
    ]
    group = topics[10:] if heldout else topics[:10]
    groups["conversation"] = [(f"user: {q} assistant:", a) for q, a in group]
    # Balance prompt families during training. Evaluation counts each item once.
    if not heldout:
        groups["chat"] += groups["conversation"] * 24
    if extra:
        for line in Path(extra).read_text(encoding="utf8").splitlines():
            obj = json.loads(line)
            if obj["split"] not in ("train", "test"):
                raise ValueError("Expected a train or test split")
            if (obj["split"] == "test") == heldout:
                groups["chat"].append((f"user: {obj['prompt']} assistant:", obj["reply"]))
    return groups


def encode(groups, vocab, device):
    # Build the vocabulary from training text alone. Right padding is after
    # all targets, so its state cannot affect a scored token.
    ids = {w:i for i,w in enumerate(vocab)}
    encoded = {}
    for key, rows in groups.items():
        streams, targets = [], []
        for prefix, answer in rows:
            pre = tokens(prefix)
            words = pre + tokens(answer)
            if len(words) > 96 or len(words) == len(pre):
                raise ValueError("Expected a nonempty reply and at most 96 tokens combined")
            seq = [ids["<bos>"]] + [ids.get(w,0) for w in words] + [ids["<eos>"]]
            streams.append(seq[:-1])
            targets.append([-100]*len(pre) + seq[1+len(pre):])
        length = max(map(len,streams))
        def padded(vals, v):
            return torch.tensor([t+[v]*(length-len(t)) for t in vals],device=device)
        encoded[key] = (padded(streams, 0), padded(targets, -100))
    return encoded


def objective(model, x, y, _):
    logits = model(x, sequence=True)
    return F.cross_entropy(logits.flatten(0, 1), y.flatten(), ignore_index=-100)


@torch.no_grad()
def metrics(model, xy):
    x, y = xy
    logits = torch.cat([model(chunk, sequence=True) for chunk in x.split(64)])
    loss = F.cross_entropy(logits.flatten(0, 1), y.flatten(), ignore_index=-100)
    pred, mask = logits.argmax(-1), y.ne(-100)
    first = mask.long().argmax(-1, keepdim=True)
    return dict(prompts=len(y), targets=int(mask.sum()), nll=float(loss), perplexity=math.exp(float(loss)),
                token_accuracy=float((pred[mask]==y[mask]).float().mean()),
                first_accuracy=float((pred.gather(1, first)==y.gather(1, first)).float().mean()),
                exact=float(((pred == y) | ~mask).all(-1).float().mean()))


@torch.no_grad()
def generate(model, vocab, prompt, limit=24, temperature=0.):
    state = model.initial(1)
    words, index = [], {word:i for i,word in enumerate(vocab)}
    def push(i):
        return model.step(torch.tensor([i], device=model.spatial.device),state)[0]
    for w in ["<bos>"] + tokens(prompt):
        state = push(index.get(w,0))
    for _ in range(limit):
        logits = model.read(state)[0]
        idx = int(logits.argmax()) if temperature <= 0 else int(torch.multinomial((logits/temperature).softmax(-1), 1))
        if vocab[idx] == "<eos>":
            break
        words.append(vocab[idx])
        state = push(idx)
    return re.sub(r" ([.?!,:])", r"\1", " ".join(words))


def grow(source, vocab):
    cfg = json.loads(source.with_suffix(".json").read_text())["config"]
    model = NCA(Config(**{**cfg, "vocab": len(vocab), "outputs": len(vocab)}))
    old = torch.load(source.with_suffix(".pt"), map_location="cpu", weights_only=True)
    weights = model.state_dict()
    for key, value in old.items():
        if key == "embed.weight":
            weights[key][:len(VOCAB)] = value
        elif key.startswith("readout."):
            for i, word in enumerate(COLORS):
                weights[key][vocab.index(word)] = value[i]
        else:
            weights[key].copy_(value)
    return model


def with_replay(train_set, key):
    # Keep half of the pool on the newest task, and share the remainder
    # equally between the earlier tasks. No test examples enter the pool.
    if key == "completion":
        return train_set[key]
    groups = ["reading", "completion"] if key == "reading" else ["chat", "chat", "completion", "reading"]
    length = max(train_set[k][0].size(1) for k in groups)
    target_size = max(len(train_set[k][0]) for k in groups)
    def merge(i, fill):
        tensors = []
        for name in groups:
            rows = train_set[name][i]
            idx = torch.arange(target_size,device=rows.device)%len(rows)
            tensors.append(F.pad(rows[idx],(0,length-rows.size(1)),value=fill))
        return torch.cat(tensors)
    return merge(0, 0), merge(1, -100)


def train(args, seed, folder, device):
    torch.manual_seed(seed)
    train_rows, test_rows = lessons(False, args.extra), lessons(True, args.extra)
    new = {w for rows in train_rows.values() for pair in rows for text in pair for w in tokens(text)}
    vocab = VOCAB + ["<bos>", "<eos>"] + sorted(new-set(VOCAB))
    train_set, test_set = [encode(rows, vocab, device) for rows in (train_rows, test_rows)]
    source = ROOT / "runs" / args.source / f"dual-{seed}"
    model = grow(source, vocab).to(device)
    report = dict(vocab=vocab, config=asdict(model.cfg), seed=seed, options=vars(args),
                  parameters=sum(p.numel() for p in model.parameters()), stages=[])
    capture = device.type == "cuda"
    opt = torch.optim.AdamW(model.parameters(), lr=.004, weight_decay=.001, capturable=capture, fused=capture)
    rng = torch.Generator().manual_seed(seed+3000)
    for key in ("completion", "reading", "chat"):
        model.train()
        dataset = with_replay(train_set,key) if args.replay else train_set[key]
        ids = torch.randint(len(dataset[0]),(args.updates,32),generator=rng).to(device)
        if capture:
            torch.cuda.reset_peak_memory_stats(device)
        sync(device)
        start = time.perf_counter()
        trace = train_block(model,opt,dataset,ids,False,capture,objective=objective)
        sync(device)
        elapsed = time.perf_counter()-start
        peak = torch.cuda.max_memory_allocated(device) if capture else None
        model.eval()
        scores = {k: metrics(model,v) for k,v in test_set.items()}
        examples = [{"prompt": p, "expected": a, "generated": generate(model,vocab,p)} for p,a in test_rows["conversation"]]
        report["stages"].append(dict(task=key, loss=trace, seconds=elapsed, test=scores,
                                     peak_allocated_bytes=peak, samples=examples,
                                     train_positions=ids.numel()*dataset[0].shape[1],
                                     train_targets=int((dataset[1][ids] != -100).sum())))
        torch.save({k:v.detach().cpu() for k,v in model.state_dict().items()},folder/f"{key}-{seed}.pt")
        print(seed, key, round(elapsed,2), scores[key], samples_text(examples), flush=True)
    (folder/f"language-{seed}.json").write_text(json.dumps(report, indent=2)+"\n")


def samples_text(examples):
    return [row["generated"] for row in examples]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--source", default="lessons")
    p.add_argument("--out", required=True)
    p.add_argument("--extra", help="Optional JSONL with split, prompt and reply")
    p.add_argument("--device",default="cuda:0" if torch.cuda.is_available() else "cpu")
    p.add_argument("--updates",type=int,default=160)
    p.add_argument("--replay", action="store_true", help="Rehearse earlier lessons within the same update budget")
    p.add_argument("--seeds", default="1,2,3")
    p.add_argument("--prompt", help="Greedy reply from existing --out and first seed")
    p.add_argument("--temperature",type=float,default=0.)
    args = p.parse_args()
    if args.updates < 1:
        p.error("Use at least one update per stage")
    if Path(args.out).name != args.out or args.out in (".",".."):
        p.error("Use a directory name under runs")
    torch.set_num_threads(2)
    folder = ROOT / "runs" / args.out
    device = torch.device(args.device)
    if device.type == "cuda":
        torch.cuda.set_device(device)
        torch.cuda.set_stream(torch.cuda.Stream(device=device))
    seeds = list(dict.fromkeys(map(int,args.seeds.split(","))))
    if args.prompt is not None:
        seed = seeds[0]
        info = json.loads((folder/f"language-{seed}.json").read_text())
        model = NCA(Config(**info["config"]))
        model.load_state_dict(torch.load(folder/f"chat-{seed}.pt", weights_only=True, map_location="cpu"))
        print(generate(model.to(device).eval(), info["vocab"], f"user: {args.prompt} assistant:",temperature=args.temperature))
        return
    folder.mkdir(parents=True, exist_ok=False)
    for seed in seeds:
        train(args,seed,folder,device)


if __name__ == "__main__":
    main()
