"""Independent CPU evaluation of the frozen phase-one causal surface decoder."""
from pathlib import Path
import argparse
import json
import math
import re

import numpy as np
import torch
from torch.nn import functional as F
from lnca.corpus import (CACHE, ROOT, PLACES, article_text, atomic, check_file,
                         digest, documents, tokenizer, transform, _ordered)
from lnca.model import Model
from lnca.tokens import I

PROTOCOL_PATH = Path(__file__).with_name("language_protocol.json")
RULES = json.loads(PROTOCOL_PATH.read_text(encoding="utf8"))


def questions():
    for frame, (job, near, name) in enumerate(zip(RULES["subjects"], RULES["attractors"],
                                                  RULES["names"], strict=True)):
        one = "child" if near == "children" else near[:-1]
        cases = [
            ("direct", f"{name} says the {job}", "is", "are", "early."),
            ("direct", f"{name} says the {job}s", "are", "is", "early."),
            ("intervening", f"The {job} near the {near}", "is", "are", "early."),
            ("intervening", f"The {job}s near the {one}", "are", "is", "early."),
            ("reflexive", "The man next to the woman introduced", "himself", "herself", f"to {name}."),
            ("reflexive", "The woman next to the man introduced", "herself", "himself", f"to {name}."),
            ("past", f"Yesterday {name} did not", "call", "called", "the manager."),
            ("past", f"Yesterday {name}", "called", "call", "the manager."),
        ]
        for i, (family, left, right, wrong, end) in enumerate(cases):
            yield {"frame":frame, "family":family, "pair":i,
                   "good":f" {left} {right} {end}", "foil":f" {left} {wrong} {end}"}


def vectors(items, model):
    """Compute teacher-forced causal NLL, ignoring prefixes and all padding."""
    output = np.empty(len(items), dtype=np.float64)
    # Keep memory bounded even for 512-token rows with a large vocabulary.
    order = sorted(range(len(items)), key=lambda i:len(items[i][0]))
    for start in range(0, len(items), 8):
        group = order[start:start+8]
        length = max(len(items[i][0]) for i in group)
        ids = torch.zeros((len(group), length), dtype=torch.long)
        gold = torch.full_like(ids, -100)
        for j, i in enumerate(group):
            words, targets = items[i]
            if not 0 < len(words) == len(targets) <= 512:
                raise ValueError("Invalid probe length")
            ids[j, :len(words)] = torch.as_tensor(words)
            gold[j, :len(words)] = torch.as_tensor(targets)
        logits = model.logits(model(ids)).transpose(1, 2).contiguous()
        losses = F.cross_entropy(logits, gold, reduction="none").double().sum(1)
        output[group] = losses.tolist()
    if not np.all(np.isfinite(output)):
        raise ArithmeticError("Nonfinite NLL")
    return output


def examples(tok, split):
    origin, rows = [], []
    index = documents()
    # Source bytes are verified against their immutable article digests on read.
    with (CACHE / f"{split}.utf8").open("rb") as f:
        for d in index[split]:
            for i, line in enumerate(article_text(f, d).splitlines(keepends=True)):
                target = tok.encode(line, add_special_tokens=False).ids
                if any(token < 128 for token in target):
                    raise ValueError("Control token in prose")
                previous = [I["BOS"]] + target[:-1]
                for t in range(0, len(target), 512):
                    rows.append((previous[t:t+512], target[t:t+512]))
                    origin.append([d[0], i, t, len(rows[-1][0])])
    return origin, rows


def probes(tok, config):
    """Use real, in-budget city mentions. No raw WikiText text is exported."""
    def encode(s):
        return tok.encode(s, add_special_tokens=False).ids
    results, items = [], []
    seed = config["seed"]
    pattern = re.compile(r" (" + "|".join(PLACES) + r")\b")
    raw_n, swap_n = 0, 0
    with (CACHE / "train.utf8").open("rb") as f:
        for d in _ordered("train", documents(), seed, 0)[:64]:
            text = article_text(f, d)
            swapped, edits = transform(text, "swapped", d[0], seed)
            raw_n += len(encode(text))
            swap_n += len(encode(swapped))
            if max(raw_n, swap_n) > config["limits"][0]:
                break
            used = set()
            changed = {i:v for i, _, v in edits}
            for m in pattern.finditer(text):
                raw, other = m[1], changed.get(m.start(1))
                if not other or raw in used or len(encode(" "+raw)) != len(encode(" "+other)):
                    continue
                start = m.start()-48
                prefix = text[start:m.start()]
                if start < 0 or raw in prefix or other in prefix or "\n" in prefix:
                    continue
                if any(i < m.start() and j > start for i, j, _ in edits):
                    continue
                p = encode(prefix)
                used.add(raw)
                results.append({"article": d[0], "source_offset":m.start(1)})
                for label in (raw, other):
                    target = encode(" "+label)
                    items.append(([I["BOS"]] + p + target[:-1], [-100]*len(p)+target))
                if len(results) == 48:
                    return results, items
    return results, items


def bootstrap(group, fn):
    group = np.asarray(group)
    idx = np.random.default_rng(12311).integers(0,len(group),size=(10000,len(group)))
    boot = fn(group[idx].mean(axis=1))
    return np.percentile(boot,[2.5,97.5]).tolist()


def preference(a, b):
    return float(a < b) + .5*float(a == b)


@torch.inference_mode()
def score(folder, split="validation", phase=1):
    """Return scalar metrics and save per-item rows under results/language."""
    if split not in ("validation", "test") or phase not in (1, 2, 3, 4):
        raise ValueError("Invalid language evaluation")
    folder = Path(folder)
    if not folder.is_dir():
        folder = ROOT / "runs" / folder
    ckpt = folder / f"phase{phase}.pt"
    frozen = digest(ckpt)
    state = torch.load(ckpt, weights_only=True, map_location="cpu")
    config = state["config"]
    check_file(CACHE/"tokenizer.json", config["tokenizer"])
    check_file(CACHE/"documents.json", config["corpus"])
    if state["phase"] != phase:
        raise ValueError("Phase mismatch")
    tok = tokenizer()
    model = Model(config["size"])
    model.load_state_dict(state["weights"], strict=True)
    model.eval()
    items = list(questions())
    encoded = [tok.encode(row[k]).ids for row in items for k in ("good", "foil")]
    nlls = vectors([([I["BOS"]]+s[:-1], s) for s in encoded], model)
    for row, a, b in zip(items,nlls[::2],nlls[1::2],strict=True):
        row.update(good_nll=a, foil_nll=b, correct=preference(a,b))
    families = {k:float(np.mean([q["correct"] for q in items if q["family"]==k]))
                for k in sorted({q["family"] for q in items})}
    frames = np.array([q["correct"] for q in items]).reshape(-1,8).mean(axis=1)
    facts, candidates = probes(tok, config)
    losses = vectors(candidates, model)
    for row, a, b in zip(facts,losses[::2],losses[1::2],strict=True):
        row.update(raw_nll=a, swapped_nll=b, raw_preferred=preference(a,b))
    origin, targets = examples(tok,split)
    losses = vectors(targets, model)
    articles = {}
    for (key, line, t, count), loss in zip(origin, losses, strict=True):
        pair = articles.setdefault(key,[0.,0])
        pair[0] += loss
        pair[1] += count
    nll, n = np.array(list(articles.values())).sum(axis=0)
    summary = dict(run=config["name"], split=split, phase=phase, checkpoint=frozen,
                   protocol=digest(PROTOCOL_PATH), tokenizer=config["tokenizer"],
                   articles=len(articles), tokens=int(n), loss=nll/n, perplexity=math.exp(nll/n),
                   perplexity_ci=bootstrap(list(articles.values()), lambda x:np.exp(x[:,0]/x[:,1])),
                   grammar=frames.mean(), grammar_ci=bootstrap(frames,lambda x:x),
                   grammar_pairs=len(items), families=families, city_probes=len(facts),
                   raw_city_preference=(float(np.mean([r["raw_preferred"] for r in facts])) if facts else None))
    out = ROOT / "results/language" / folder.name
    out.mkdir(exist_ok=True, parents=True)
    if digest(ckpt) != frozen:
        raise ValueError("Checkpoint changed during evaluation")
    atomic(out / f"{split}-phase{phase}.json", dict(summary=summary, articles=articles,
                                                    questions=items, city_probes=facts))
    return summary


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folders", nargs="*")
    parser.add_argument("--split", choices=["validation","test"], default="validation")
    parser.add_argument("--phase", type=int, choices=[1,2,3,4], default=1)
    parser.add_argument("--threads", type=int, default=4)
    args = parser.parse_args()
    torch.set_num_threads(args.threads)
    jobs = args.folders or sorted(p.parent for p in (ROOT/"runs").glob(f"*/phase{args.phase}.pt")
                                  if not p.parent.name.startswith("smoke-"))
    if not jobs:
        parser.error("No trained checkpoints found")
    for job in jobs:
        print(json.dumps(score(job, args.split, args.phase)), flush=True)
