"""Independent CPU evaluation for the 1.3 latest-fact task.

The only project import is checkpoint loading. Each question starts from an
empty grid and replays the same prefix. All-person success requires every
query about that prefix to be answered correctly. Run python -B audit.py
and add --write to regenerate audited.csv and audited.json. Add --retention
to evaluate the reset-trained checkpoints and use the _retention suffix.
"""
import argparse
import csv
import hashlib
import json
import random
from collections import defaultdict
from itertools import combinations, permutations
from pathlib import Path
from statistics import mean

import torch

ROOT = Path(__file__).resolve().parent
LIKES, SILENT = 20, 21


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def training_check(path):
    """Reconstruct the minibatch stream with an independent label oracle.

    Matching its digest ties the disjointness test to each saved run log.
    """
    record = json.loads(path.with_suffix(".json").read_text(encoding="utf8"))
    seed = record["seed"]
    require(record["model"] == path.parent.name and path.stem == f"seed-{seed}", "Unexpected record")
    rng = random.Random(41000 + seed)
    total = record["options"]["batch"] * record["options"]["updates"]
    digest = hashlib.sha256()
    words = 0
    for _ in range(total):
        size = rng.randrange(1, 5)
        while True:
            people = rng.sample(range(6), size)
            if not {0, 1} <= set(people):
                break
        order = people[:]
        for _ in range(rng.randrange(3)):
            pos = rng.randint(1, len(order))
            order.insert(pos, order[rng.randrange(pos)])
        facts = []
        for person in order:
            c = rng.randrange(4)
            last = next((v for n, v in reversed(facts) if n == person), -1)
            if last == c:
                c = (c + rng.randint(1, 3)) % 4
            facts.append((person, c))
        q = people[rng.randrange(size)]
        label = next(c for n, c in reversed(facts) if n == q)
        stream = [w for n, c in facts for w in (n, LIKES, c+16)]
        words += len(stream)+2
        gap = (0, 0, 1, 2, 4)[rng.randrange(5)]
        stream.extend([SILENT]*gap + [q, LIKES])
        digest.update(bytes([SILENT]*(24-len(stream)) + stream + [label]))
    require(digest.hexdigest() == record["train_sha256"] and words == record["words"],
            f"Training fingerprint mismatch for {path.name}")
    return dict(training_rows=total, training_sha256=digest.hexdigest())


def triples(groups):
    for group in groups:
        for order in permutations(group):
            for colours in permutations(range(4), 3):
                yield tuple(zip(order, colours))


def corrections():
    """Matched tracks share their starting facts. All three possible targets
    get the same unused colour. The second write updates a bystander.
    The last write restores the first target's original colour.
    """
    start = list(triples([(0, 1, 2)]))
    tracks = []
    for initial in start:
        free, = set(range(4)).difference(c for _, c in initial)
        for i, (a, colour_a) in enumerate(initial):
            b, colour_b = initial[(i+1) % 3]
            tracks.append(initial + ((a, free), (b, colour_a), (a, colour_b), (a, colour_a)))
    return [start] + [[t[:end] for t in tracks] for end in range(4, 8)]


def rotations(facts):
    for k in range(4):
        yield tuple((n, (c+k) % 4) for n, c in facts)


def width(n):
    """Two name orders, each with all four cyclic relabellings of colours."""
    r = random.Random(41700+n)
    for i in range(2):
        if n == 1:
            people = [6 if i == 0 else 15]
        elif n == 2:
            people = [i, 1-i]
        else:
            people = [0, 1] + r.sample(range(2, 16), n-2)
            r.shuffle(people)
        yield from rotations([(p, r.randrange(4)) for p in people])


def long_streams():
    """16 people. Preserve the first four through 48 changes to the other 12."""
    r = random.Random(21192)
    for _ in range(2):
        names = r.sample(range(16), 16)
        state = {n: r.randrange(4) for n in names}
        facts = list(state.items())
        for _ in range(4):
            for n in r.sample(names[4:], 12):
                state[n] = (state[n]+r.randrange(1, 4)) % 4
                facts.append((n, state[n]))
        yield from rotations(facts)


def delayed():
    # Two swaps through intermediate collisions. All final answers differ
    # from the initial ones. Each individual identity has balanced labels.
    for ids in [(0, 1, 6, 7), (14, 15, 2, 3)]:
        yield from rotations(list(zip(ids*2, (0, 1, 2, 3, 1, 0, 3, 2))))


def pack(worlds, gap=0):
    """Construct tokens independently of training. Reference answers use
    the final occurrence of the queried ID, even after repeated revisions.
    """
    queries, answers, previous = [], [], []
    require(len(worlds) == len(set(worlds)), "Duplicate fact sequence within a cohort")
    for facts in worlds:
        history = defaultdict(list)
        stream = []
        for n, c in facts:
            require(0 <= n < 16 and 0 <= c < 4, "Invalid fact")
            history[n].append(c)
            stream.extend((n, LIKES, c+16))
        require({0, 1} <= set(history) or max(history) >= 6, "Possible training overlap")
        stream.extend([SILENT]*gap)
        for n, colours in history.items():  # first appearance order
            queries.append(stream+[n, LIKES])
            last = next(c for who, c in reversed(facts) if who == n)
            require(last == colours[-1], "Reference mismatch")
            answers.append(last)
            previous.append(colours[-2] if len(colours) > 1 else -1)
    x = torch.tensor(queries)
    y = torch.tensor(answers).view(len(worlds), -1)
    old = torch.tensor(previous).view_as(y)
    require(torch.bincount(y.flatten(), minlength=4).tolist() == [len(x)//4]*4,
            "Unbalanced answer classes")
    require((old != y).all(), "An edit must alter the previous value")
    return x, y, old


def suite():
    yield "held_triples", list(triples([(0, 1, n) for n in range(2, 6)])), 0, {}
    yield "novel_triples", list(triples(combinations((6, 7, 8, 9), 3))), 0, {}
    for i, worlds in enumerate(corrections()):
        yield f"edit_{i}", worlds, 0, {}
    for n in range(1, 17):
        yield f"people_{n:02}", list(width(n)), 0, {}
    yield "stream_64", list(long_streams()), 0, {}
    waits = list(delayed())
    for gap in (0, 6, 24, 96):
        yield f"gap_{gap}", waits, gap, {}
        if gap:
            yield f"clear_{gap}", waits, gap, {"clear": True}
    yield "erase_6", waits, 6, {"erase": True}
    yield "cut", waits, 0, {"cut": True}
    yield "wall", waits, 0, {"wall": True}


def evaluate_calls(net, x, **options):
    z = torch.cat([net(batch, **options) for batch in x.split(256)])
    require(z.shape == (len(x), 4) and torch.isfinite(z).all(), "Invalid logits")
    return z


def counts(pred, y, old):
    right = pred == y
    edited = old >= 0
    return dict(total=y.numel(), correct=int(right.sum()),
                episodes=len(y), complete=int(right.all(1).sum()),
                edited=int(edited.sum()), edited_correct=int(right[edited].sum()),
                stale=int((pred == old).sum()), untouched_correct=int(right[~edited].sum()))


def structural_checks():
    for name, worlds, gap, _ in suite():
        x, y, old = pack(worlds, gap)
        require(counts(y, y, old)["complete"] == len(y), "Bad all-person grouping")
        if name.endswith("triples"):
            require(y.shape == (576, 3), "Triple count")
            last = x[:, -3].view_as(y)-16
            shortcut = counts(last, y, old)
            require((shortcut["correct"], shortcut["complete"]) == (576, 0), "Shortcut check")
        if name == "stream_64":
            require(y.shape == (8, 16) and (old[:, :4] == -1).all()
                    and (old[:, 4:] >= 0).all(), "Stream structure")
        if name == "edit_1":
            require(y.shape == (432, 3) and (old >= 0).sum() == 432, "Matched target counts")
            require(counts(old.clamp_min(0), y, old)["stale"] == 432, "Stale check")


@torch.inference_mode()
def audit(net):
    scores, controls, prefixes = {}, {}, []
    for name, worlds, gap, options in suite():
        x, y, old = pack(worlds, gap)
        z = evaluate_calls(net, x, **options)
        pred = z.argmax(-1).view_as(y)
        scores[name] = counts(pred, y, old)
        if name.startswith("edit_"):
            prefixes.append(pred == y)
            if name != "edit_0":
                latest = x[:, -5] == x[:, -2]
                right = (pred == y).flatten()
                scores[name].update(target_correct=int(right[latest].sum()),
                                    other_correct=int(right[~latest].sum()))
        if name in ("cut", "wall"):
            empty = evaluate_calls(net, x[:1].expand_as(x).contiguous(), **options)
            require(torch.equal(z, empty), f"Inputs leaked through {name}")
            require(scores[name]["correct"] == len(x)//4, f"{name} failed chance control")
        if name == "erase_6":
            # Same sequence of names and queries, different colours.
            other = x.reshape(2, 4, 4, -1).roll(1, 1).reshape_as(x)
            require(torch.equal(z, evaluate_calls(net, other, **options)), "Erase leaked facts")
            require(scores[name]["correct"] == len(x)//4, "Erase failed chance control")
        if name == "gap_0":
            # Same batch positions for both passes avoid false differences
            # from floating-point reductions. One query, one verb, four
            # blanks give five elapsed steps, one fewer than six edges.
            other = x.reshape(8, 4, -1).roll(1, 1).reshape_as(x)
            require(torch.equal(other[:, :-2], x[:, :-2]) and
                    (other[:, -2] != x[:, -2]).all(), "Counterfactual mismatch")
            for b in (4, 5, 7):
                left = evaluate_calls(net, x, blanks=b) if b != 7 else z
                right = evaluate_calls(net, other, blanks=b)
                controls[f"query_max_logit_change_blanks_{b}"] = float((left-right).abs().max())
                if b == 4:
                    require(torch.equal(left, right), "Reader responded before six hops")

    before = prefixes[0].all(1)
    after = torch.stack([p.all(1) for p in prefixes[1:]])
    tracks = before.repeat_interleave(3) & after.all(0)
    controls.update(edit_tracks=432, complete_tracks=int(tracks.sum()),
                    starting_worlds=144,
                    all_targets_after_first_edit=int((before & after[0].view(-1, 3).all(1)).sum()),
                    complete_all_tracks=int(tracks.view(-1, 3).all(1).sum()))
    return dict(counts=scores, controls=controls)


def summary(records):
    for key in records[0]["counts"]:
        points = [r["counts"][key] for r in records]
        p = points[0]
        n = p["total"]
        def ratio(metric, denominator):
            return mean(r[metric] for r in points)/denominator if denominator else None
        yield dict(test=key, checkpoints=len(points), questions_each=n,
                   accuracy=ratio("correct", n), worst_accuracy=min(r["correct"] for r in points)/n,
                   episodes_each=p["episodes"], all_people=ratio("complete", p["episodes"]),
                   edited_each=p["edited"], edited=ratio("edited_correct", p["edited"]),
                   stale=ratio("stale", p["edited"]),
                   untouched=ratio("untouched_correct", n-p["edited"]),
                   last_target=ratio("target_correct", p["episodes"]) if "target_correct" in p else None,
                   others=ratio("other_correct", n-p["episodes"]) if "other_correct" in p else None)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Save audited.csv and audited.json")
    parser.add_argument("--check-design", action="store_true", help="Check cases without a model")
    parser.add_argument("--retention", action="store_true", help="Use runs/retention and separate outputs")
    args = parser.parse_args()
    torch.set_num_threads(2)
    structural_checks()
    if args.check_design:
        print("Independent test design checks passed.")
        return
    from model import load_model
    group = "retention" if args.retention else "primary"
    stem = "audited_retention" if args.retention else "audited"
    paths = sorted((ROOT/"runs"/group).glob("*.pt"))
    require([p.stem for p in paths] == [f"seed-{i}" for i in range(1, 6)],
            f"Expected five checkpoints in runs/{group}")
    records = []
    for path in paths:
        metadata = training_check(path)
        result = audit(load_model(path).cpu().eval())
        records.append(dict(checkpoint=path.name, sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                            **metadata, **result))
        print(path.name, result["controls"], flush=True)
    rows = list(summary(records))
    for r in rows:
        print(f"{r['test']:16} {r['questions_each']:5} questions, "
              f"accuracy {r['accuracy']:.2%}, complete {r['all_people']:.2%}")
    if args.write:
        report = dict(
            unit="Counts per checkpoint. Every episode is replayed once per person from empty state.",
            split="Training fingerprints verified. Each test includes both 0 and 1 or an identity above 5.",
            all_people="All people in the same history are queried correctly.",
            edited="People with at least one correction. Stale means predicting their preceding value.",
            last_target="Person named in the most recent write. Others includes earlier edit targets.",
            tracks="All 3 questions before and after each of 4 edits. All tracks groups 3 possible first targets.",
            sampling="Same test cases in each checkpoint. Families share prefixes and must not be pooled.",
            checkpoints=records)
        if args.retention:
            report["training"] = ("Raw stream fingerprints before the retention intervention. "
                                  "Half the minibatch gets six extra silent ticks before the question "
                                  "and a fast-state plus signal reset. The other half gets left padding.")
        (ROOT/f"{stem}.json").write_text(json.dumps(report, indent=2, allow_nan=False)+"\n", encoding="utf8")
        with (ROOT/f"{stem}.csv").open("w", newline="", encoding="utf8") as f:
            writer = csv.DictWriter(f, fieldnames=rows[0])
            writer.writeheader()
            writer.writerows(rows)


if __name__ == "__main__":
    main()
