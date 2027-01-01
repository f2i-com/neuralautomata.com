"""Independent CPU audit of the Recall NCA 1.4 controlled language.

Only checkpoint loading and inference use the study model. Run with
--check-design to inspect the test design without a checkpoint, or --write
to export audited.csv and audited.json from the five main checkpoints.
"""
import argparse
from collections import Counter
import csv
import hashlib
import json
from pathlib import Path
import random
from statistics import mean

import torch

ROOT = Path(__file__).resolve().parent
ASK, NONE, CONFLICT = 5, 20, 21
ACTS = ("report_A", "report_B", "withdraw_A", "withdraw_B", "maybe", "ask", "joke", "chat")
PREFIXES = (
    "absent", "first", "correction", "agree", "disagree", "resolved_by_edit",
    "conflict_again", "remove_later", "empty", "reinstate", "disagree_again",
    "remove_earlier", "empty_again"
)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def value(n, r, j):
    """A colour for likes, a different person for the other relationships."""
    if r == 0:
        return 16 + (n+j) % 4
    return (n + 1 + (3*r + j) % 15) % 16


def query(n, r):
    return ASK, n, r, NONE


def answer(stream):
    """Read backwards from the question, stopping at each source's latest action."""
    _, n, r, _ = stream[-1]
    observations = []
    for owner in (0, 1):
        for a, person, relation, obj in reversed(stream[:-1]):
            if (person, relation) == (n, r) and a in (owner, owner+2):
                if a == owner:
                    observations.append(obj)
                break
    if not observations:
        return NONE
    return observations[0] if observations[0] == observations[-1] else CONFLICT


def training_check(path):
    """Regenerate the training inputs and labels without importing the training sampler.

    Capital and lowercase letters are reports by the two speakers. X and Y
    identify distinct objects. A dash and an underscore are their withdrawals.
    """
    meta = json.loads(path.with_suffix(".json").read_text(encoding="utf8"))
    seed, opts = meta["seed"], meta["options"]
    require(path.name == f"seed-{seed}.pt" and meta["model"] == path.parent.name,
            "Checkpoint metadata mismatch")
    allowed = [(n, r) for n in range(8) for r in range(4) if n % 4 != r]
    scripts = ("", "X-", "X", "XY", "Xx", "Xy", "Xy-", "yXY", "Xxy", "XYX",
               "Xy_", "X-y", "XyX", "Xyy", "Xy_-", "Xy-X", "Xyx", "XXY", "X_", "Xy_Y")
    rng = random.Random(34000 + seed)
    total = opts["steps"] * opts["batch"]
    digest, labels, turns = hashlib.sha256(), bytearray(), 0
    def draw(r):
        return 16 + rng.randrange(4) if r == 0 else rng.randrange(8)
    for _ in range(total):
        n, r = rng.choice(allowed)
        a = rng.randrange(2)
        x = y = draw(r)
        while y == x:
            y = draw(r)
        events = {"X": (a, x), "x": (1-a, x), "Y": (a, y), "y": (1-a, y),
                  "-": (a+2, NONE), "_": (3-a, NONE)}
        script = scripts[rng.randrange(20 if opts["expanded"] else 10)]
        length = rng.randrange(max(1, len(script)), 13)
        positions = sorted(rng.sample(range(length), len(script)))
        stream = [None] * length
        for tick, symbol in zip(positions, script):
            act, obj = events[symbol]
            stream[tick] = (act, n, r, obj)
        for tick in range(length):
            if stream[tick] is not None:
                continue
            if rng.random() < .5:
                act = (0, 0, 0, 1, 1, 1, 2, 3)[rng.randrange(8)]
                person, rel = n, r
                while (person, rel) == (n, r):
                    person, rel = rng.choice(allowed)
            else:
                act = rng.randrange(4, 8)
                person, rel = (n, r) if rng.random() < .68 else rng.choice(allowed)
            stream[tick] = (act, person, rel, NONE if act in (2, 3, ASK) else draw(rel))
        stream.append(query(n, r))
        require(all(p < 8 and p % 4 != c and (v < 8 or 16 <= v <= NONE)
                    for _, p, c, v in stream), "Held-out item in training")
        turns += len(stream)
        digest.update(bytes((8, 0, 0, NONE)) * (12-length))
        digest.update(bytes(v for row in stream for v in row))
        labels.append(answer(stream))
    digest.update(labels)
    require(digest.hexdigest() == meta["train_digest"] and turns == meta["turns"],
            f"Training replay failed on {path}")
    return dict(rows=total, turns=turns, sha256=digest.hexdigest(), seed=seed,
                expanded=opts["expanded"], auxiliary_weight=opts["aux"])


def validate(stream):
    """Second, forward replay to check the backwards oracle and held-out status."""
    require(stream[-1][0] == ASK, "Missing question")
    claims = {}
    held = False
    for a, n, r, v in stream:
        require(0 <= a < 8 and 0 <= n < 16 and 0 <= r < 4, "Out-of-domain turn")
        held |= n >= 8 or n % 4 == r
        if a in (2, 3, ASK):
            require(v == NONE, "Expected no object")
        else:
            require(16 <= v < 20 if r == 0 else 0 <= v < 16 and v != n, "Bad object")
        if a < 2:
            claims[n, r, a] = v
        elif a < 4:
            claims.pop((n, r, a-2), None)
    require(held, "Missing held-out key in test history")
    active = {v for (p, rel, _), v in claims.items() if (p, rel) == (n, r)}
    expected = CONFLICT if len(active) == 2 else next(iter(active), NONE)
    require(answer(stream) == expected, "Independent oracles disagree")
    return expected


def keys(novel):
    if novel:
        return [(n, r) for n in range(8, 16) for r in range(4)]
    return [(n, n % 4) for n in range(8)]


def act_groups(novel):
    """Same prior claim. Change the competing turn's act with all else fixed."""
    for n, r in keys(novel):
        for owner in range(2):
            old, new = value(n, r, 0), value(n, r, 1)
            group = []
            for a in range(8):
                obj = NONE if a in (2, 3, ASK) else new
                history = ((owner, n, r, old), (a, n, r, obj), query(n, r))
                expected = {owner: new, 1-owner: CONFLICT, owner+2: NONE}.get(a, old)
                require(answer(history) == expected, "Action table error")
                group.append(history)
            yield group


def all_relations():
    """Every subject has a value on each of four keys. Query all four."""
    for n in range(16):
        for j in range(4):
            order = [(r+j) % 4 for r in range(4)]
            history = tuple(((n+r+j) % 2, n, r, value(n, r, j)) for r in order)
            yield [history + (query(n, r),) for r in range(4)]


def boards(revisit):
    """Four shuffled 64-key histories. Rotate outcomes at every key."""
    for j in range(4):
        rng = random.Random(8720+j)
        start, changes, questions, expected = [], [], [], []
        for n in range(16):
            for r in range(4):
                a = (n//4+r+j) % 2
                x, y = value(n, r, j), value(n, r, j+1)
                event = (n+r+j) % 4
                start.append((a, n, r, x))
                changes.append(((a+2, n, r, NONE), (1-a, n, r, y),
                                (a, n, r, y), (1-a, n, r, x))[event])
                expected.append((NONE, CONFLICT, y, x)[event] if revisit else x)
                questions.append(query(n, r))
        rng.shuffle(start)
        rng.shuffle(changes)
        history = tuple(start + changes if revisit else start)
        group = [history + (q,) for q in questions]
        require(list(map(answer, group)) == expected, "Full-board status mismatch")
        yield group


def orders():
    """Keep the two reports fixed and exchange their arrival order."""
    for n, r in keys(False) + keys(True):
        first = (0, n, r, value(n, r, 0))
        group = []
        for j in (0, 1):
            second = (1, n, r, value(n, r, j))
            group.append((first, second, query(n, r)))
            group.append((second, first, query(n, r)))
        require(list(map(answer, group)) == [first[-1], first[-1], CONFLICT, CONFLICT],
                "Order invariance")
        yield group


def edits():
    """Each track has 13 checkpoints and three questions per checkpoint."""
    for n in range(16):
        r, other, peer = n % 4, (n+1) % 4, n ^ 8
        for rotation in range(2):
            x, y, z = [value(n, r, rotation+i) for i in range(3)]
            for a in range(2):
                b = 1-a
                same_person = (a, n, other, value(n, other, rotation))
                same_relation = (b, peer, r, value(peer, r, rotation+3))
                start = (same_person, same_relation)
                actions = ((a, x), (a, y), (b, y), (b, x), (a, x), (b, z),
                           (b+2, NONE), (a+2, NONE), (a, x), (b, y), (a+2, NONE), (b+2, NONE))
                changes = tuple((act, n, r, obj) for act, obj in actions)
                target = (NONE, x, y, y, CONFLICT, x, CONFLICT, x, NONE, x, CONFLICT, y, NONE)
                questions = (query(n, r), query(n, other), query(peer, r))
                track = []
                for i in range(len(PREFIXES)):
                    prefix = start + changes[:i]
                    group = [prefix + (q,) for q in questions]
                    require(tuple(map(answer, group)) == (target[i], same_person[3], same_relation[3]),
                            "Correction or collateral label mismatch")
                    track.append(group)
                yield track


def controls():
    """Each output class appears twice. Alternate queries change one field."""
    for label in range(22):
        for a in range(2):
            r = 0 if 16 <= label < 20 else 1 + (label+a) % 3
            n = 8 + (label+1+3*a) % 8
            peer, other = n ^ 8, (r+1) % 4
            x = label if label < 20 else value(n, r, 0)
            y = value(n, r, 1) if label == CONFLICT else x
            distinct = lambda who, rel: next(value(who, rel, j) for j in range(4)
                                             if value(who, rel, j) != label)
            history = ((4 if label == NONE else a, n, r, x),
                       (6 if label == NONE else 1-a, n, r, y),
                       (a, peer, r, distinct(peer, r)), (1-a, n, other, distinct(n, other)))
            group = [history + (q,) for q in (query(n, r), query(peer, r), query(n, other))]
            require(answer(group[0]) == label and all(answer(t) != label for t in group[1:]),
                    "Uninformative query counterfactual")
            yield group


def batch(groups):
    seqs = [item for group in groups for item in group]
    require(len(set(seqs)) == len(seqs), "Duplicate question within a test")
    x = torch.tensor(seqs, dtype=torch.long)
    labels = torch.tensor([validate(item) for item in seqs]).reshape(len(groups), -1)
    return x, labels


def prepare():
    tests = {
        "held_acts": batch(list(act_groups(False))),
        "new_acts": batch(list(act_groups(True))),
        "four_relations": batch(list(all_relations())),
        "report_order": batch(list(orders())),
        "board_64": batch(list(boards(False))),
        "board_128": batch(list(boards(True))),
        "controls": batch(list(controls())),
    }
    for label, groups in zip(PREFIXES, zip(*edits())):
        tests[label] = batch(groups)
    require(tests["held_acts"][1].shape == (16, 8), "Familiar held key coverage")
    require(tests["new_acts"][1].shape == (64, 8), "Novel key coverage")
    require(tests["four_relations"][1].shape == (64, 4), "Relationship count")
    require(tests["report_order"][1].shape == (40, 4), "Order count")
    require(tests["board_64"][1].shape == tests["board_128"][1].shape == (4, 64), "Board shape")
    for label in (NONE, CONFLICT):
        require((tests["board_128"][1] == label).sum(0).eq(1).all(), "Board rotation")
    require(Counter(tests["controls"][1][:, 0].tolist()) == Counter(list(range(22))*2), "Balance")
    require(all(tests[k][1].shape == (64, 3) for k in PREFIXES), "Incomplete tracks")
    return tests


def call(net, x, **opts):
    z = torch.cat([net(t, **opts) for t in x.split(16)])
    require(z.shape == (len(x), 22) and torch.isfinite(z).all(), "Bad logits")
    return z


def counts(pred, y):
    require(pred.shape == y.shape and y.ndim == 2, "Incorrect grouping")
    ok = pred == y
    metrics = dict(questions=y.numel(), correct=int(ok.sum()), groups=len(y),
                   complete=int(ok.all(1).sum()))
    for status, mask in (("value", y < NONE), ("unknown", y == NONE), ("conflict", y == CONFLICT)):
        metrics[status] = int(mask.sum())
        metrics[status+"_correct"] = int(ok[mask].sum())
    metrics["spurious_conflicts"] = int(((y != CONFLICT) & (pred == CONFLICT)).sum())
    metrics["spurious_unknowns"] = int(((y != NONE) & (pred == NONE)).sum())
    return metrics


def checked(net, x, y):
    return call(net, x).argmax(-1).view_as(y)


def causal(net, x, labels):
    """Match batch positions in every comparison to avoid SIMD round-off."""
    b, width = labels.shape
    original, subject, relation = x.reshape(b, width, -1, 4).unbind(1)
    y = labels[:, :1]
    require(torch.equal(original[:, :-1], subject[:, :-1]) and
            torch.equal(original[:, :-1], relation[:, :-1]), "Causal probe histories differ")
    result, details = {}, {}
    for mode in ("cut", "wall", "erase"):
        flags = {mode: True}
        z = call(net, original, **flags)
        ref = original.clone()
        if mode == "erase":
            # Feed exactly the same question with a different past.
            ref[:, :-1] = original.roll(7, 0)[:, :-1]
        else:
            ref[:] = original[:1].expand_as(ref)
        require(torch.equal(z, call(net, ref, **flags)), f"Information leaked through {mode}")
        result[mode] = counts(z.argmax(-1)[:, None], y)
        if mode != "erase":
            require(result[mode]["correct"] == b//22, f"{mode} changed with input")
        details[mode+"_predictions"] = dict(Counter(z.argmax(-1).tolist()))
    for steps in range(7):
        z = call(net, original, blanks=steps)
        for field, switch in (("subject", subject), ("relation", relation)):
            alt = call(net, switch, blanks=steps)
            delta = (z-alt).abs().amax(1)
            if steps < 6:
                require(not delta.any(), "Premature query effect")
            details[f"{field}_after_{steps}_hops"] = dict(
                max_logit_change=float(delta.max()),
                decisions_changed=int((z.argmax(-1) != alt.argmax(-1)).sum()))
    result["balanced"] = counts(z.argmax(-1)[:, None], y)
    return result, details


@torch.inference_mode()
def run(path, tests):
    from model import load_model
    training = training_check(path)
    net = load_model(path).cpu().eval()
    metrics, probes = causal(net, *tests["controls"])
    actuations = []
    for name in ("held_acts", "new_acts", "four_relations", "report_order", "board_64", "board_128"):
        x, y = tests[name]
        pred = checked(net, x, y)
        metrics[name] = counts(pred, y)
        if name.endswith("_acts"):
            actuations.append((pred, y))
        if name == "report_order":
            probes["order_inconsistent"] = int((pred[:, ::2] != pred[:, 1::2]).sum())
    all_pred, all_y = (torch.cat(v) for v in zip(*actuations))
    for j, act in enumerate(ACTS):
        metrics["act_"+act] = counts(all_pred[:, j:j+1], all_y[:, j:j+1])
    predictions, truths = [], []
    for name in PREFIXES:
        x, y = tests[name]
        pred = checked(net, x, y)
        predictions.append(pred)
        truths.append(y)
        metrics["target_"+name] = counts(pred[:, :1], y[:, :1])
    pred, y = torch.stack(predictions, 1), torch.stack(truths, 1)
    for field, name in enumerate(("target", "same_person", "same_relation")):
        metrics["track_"+name] = counts(pred[:, :, field], y[:, :, field])
    metrics["track_all"] = counts(pred.flatten(1), y.flatten(1))
    return dict(checkpoint=path.name, sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                training=training, tests=metrics, controls=probes)


def summary(records):
    for name in records[0]["tests"]:
        values = [r["tests"][name] for r in records]
        questions, groups = values[0]["questions"], values[0]["groups"]
        def accuracy(key):
            denom = sum(v[key] for v in values)
            return sum(v[key+"_correct"] for v in values)/denom if denom else None
        yield dict(test=name, checkpoints=len(values), questions_each=questions, groups_each=groups,
                   accuracy=mean(v["correct"] for v in values)/questions,
                   worst=min(v["correct"] for v in values)/questions,
                   complete=mean(v["complete"] for v in values)/groups,
                   value=accuracy("value"), unknown=accuracy("unknown"), conflict=accuracy("conflict"))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--check-design", action="store_true", help="Test the independent oracle only")
    p.add_argument("--write", action="store_true", help="Regenerate audited.csv and audited.json")
    p.add_argument("--extra", metavar="GROUP", help="Audit runs/GROUP and export to audited_GROUP.*")
    args = p.parse_args()
    torch.set_num_threads(2)
    tests = prepare()
    if args.check_design:
        print("Independent oracle and design checks passed.", {k: len(x) for k, (x, _) in tests.items()})
        return
    group = args.extra or "main"
    require(group.replace("_", "").replace("-", "").isalnum(), "Invalid group name")
    stem = "audited" if group == "main" else f"audited_{group}"
    paths = sorted((ROOT/"runs"/group).glob("*.pt"))
    require([path.name for path in paths] == [f"seed-{i}.pt" for i in range(1, 6)],
            f"Expected {group} checkpoints 1 to 5")
    records = []
    for path in paths:
        records.append(run(path, tests))
        print(path.name, "finished", flush=True)
    rows = list(summary(records))
    for row in rows:
        print(f"{row['test']}  accuracy {row['accuracy']:.2%}  complete {row['complete']:.2%}")
    if args.write:
        results = dict(
            model=group,
            replay="Regenerated all training inputs and answer labels from the seed, verified "
                   "their recorded SHA-256 and real turn count, and checked every real turn "
                   "for held-out keys or unseen names. Padding is included only in the hash.",
            split="Held keys use subjects 0..7 with relation subject mod 4. New keys use subjects 8..15.",
            status="Latest claim per source, ignoring non-reports. No remaining claims yields Unknown. "
                   "Two different remaining claims yield Conflict. Otherwise answer the sole value.",
            counts="Per checkpoint. A complete group requires every answer. Tests share prefixes, "
                   "labels and controls. Never pool as independent observations.",
            acts="One confirmed claim, then a turn varying over all eight acts. Both source roles.",
            orders="Each key has both source orders of the same agreement and disagreement.",
            board="Query all 64 keys after the first 64 statements, then after 64 more. "
                  "Each key gets a withdrawal, conflict, replacement and agreement across four rotations.",
            tracks="Each includes 13 prefixes, two untouched neighbours and the changing fact. "
                   "Strict success requires all 39 answers. Every query uses a fresh copy of its prefix.",
            causal="One 44-question panel with exactly two examples per label. One turn per tick. "
                   "Vary only the final subject or relation. Every alternate query has a different answer.",
            checkpoints=records)
        (ROOT/f"{stem}.json").write_text(json.dumps(results, indent=2, allow_nan=False)+"\n", encoding="utf8")
        with (ROOT/f"{stem}.csv").open("w", newline="", encoding="utf8") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0]))
            writer.writeheader()
            writer.writerows(rows)


if __name__ == "__main__":
    main()
