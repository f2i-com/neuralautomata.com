"""Depth probe. Run from the project root with python -B -m eval.lengths."""
import json
import random
import re

import numpy as np
import torch

from flex import Expanded, readout
from lnca.cells import Grid, NORTH, WEST
from lnca.io import digest
from lnca.planner import EDGES
from lnca.tasks import question
from lnca.tokens import FIELDS, GROUPS, I, PERSON, ROOT, SOURCE

SEED = 927410
DEPTHS = (3, 6, 12, 24, 48)
WIDTHS = (64, 128)
N = 100
MODEL = "pooled_multi-11"
SCENES = ("base", "edited_city", "rerouted", "missing")
STYLES = ("nested", "paraphrase")


@torch.inference_mode()
def long_infer(model, items):
    """Use the same lexical features, with no 80-token cut or depth input."""
    features = model.features
    for offset in range(0, len(items), 32):
        records, new = [], {}
        for text, registry in items[offset:offset + 32]:
            lookup = {name.casefold(): slot for name, slot in registry.items()}
            words = re.findall(r"[^\W_]+|[^\w\s]", text)
            keys, starts = [], []
            for i, word in enumerate(words):
                key = word.casefold()
                if key in lookup:
                    slot = lookup[key]
                    starts.append((i, slot))
                    # Reuse a trained name feature. Preserve the full address above.
                    local = PERSON[int(slot[1:]) % len(PERSON)]
                    key = "<" + local + ">"
                    ids = [I[local]]
                elif key not in features.cache and key not in new:
                    ids = features.reader.c.text(word)
                if key not in features.cache and key not in new:
                    new[key] = (I["BOS"], *ids, I["ACT"])
                keys.append(key)
            records.append((words, keys, starts))
        features.add(new)
        logits = model.model(features.matrix(records)).numpy()
        for record, scores in zip(records, logits, strict=True):
            yield readout(record, scores, limit=64)[0], len(record[0])


class Wide:
    """Single-source 4x4 planes. Unit writes have exactly one pulsing channel."""
    def __init__(self, width):
        self.state = np.zeros((width, len(FIELDS), 16, width + 1), np.float32)
        self.names = tuple("P" + str(i) for i in range(width))

    @staticmethod
    def dynamics():
        # All other pulse channels stay zero, so max over channels is the pulse.
        # For a fixed unit write the seven gate vectors are shared by all keys.
        a, b, c, d = Grid().params
        pulse = np.zeros(17, np.float32)
        incoming = np.zeros(16, np.float32)
        incoming[0] = 1
        stages = []
        for tick in range(7):
            if tick:
                incoming = np.maximum(pulse[NORTH], pulse[WEST])
            pulse[:16] = np.tanh(np.maximum(a * incoming - abs(b), 0))
            gate = np.tanh(np.maximum(c * pulse[:16] - abs(d), 0))
            stages.append((pulse[:16].copy(), gate))
        return stages

    def write(self, p, f, v):
        plane = self.state[int(p[1:]), FIELDS.index(f)]
        values = self.names if f in EDGES else GROUPS[f]
        k = 0 if v is None else 1 + values.index(v)
        for pulse, gate in STAGES:
            active = gate > 0
            current = plane[active]
            change = -current
            change[:, k] += pulse[active]
            plane[active] = current + gate[active, None] * change

    def trace(self, plan):
        if plan is None or plan[1][-1] not in FIELDS:
            return []
        p, fields = plan
        trace = []
        for f in fields:
            row = self.state[int(p[1:]), FIELDS.index(f), 15]
            k = int(row.argmax())
            values = self.names if f in EDGES else GROUPS[f]
            v = values[k - 1] if k and row[k] > .5 else "Unknown"
            trace.append((p, f, v))
            if v == "Unknown":
                break
            p = v
        return trace


STAGES = Wide.dynamics()


def parity():
    reference, wide = Grid(), Wide(len(PERSON))
    src, p = SOURCE[0], PERSON[0]
    steps = 0
    for f in FIELDS:
        for v in (*GROUPS[f], None):
            if v is None:
                reference.retract(src, p, f)
            else:
                reference.write(src, p, f, v)
            wide.write(p, f, v)
            np.testing.assert_array_equal(reference.planes[src, p, f],
                                          wide.state[0, FIELDS.index(f)])
            steps += 1
    return steps


def paraphrase(r, name, fields):
    # Each clause names one operation, without a count or structural markers.
    past = {"trusts": "trusted", "follows": "followed", "helps": "helped"}
    subject, clauses = name, []
    for f in fields[:-1]:
        clauses.append(r.choice([
            f"Find the person {subject} {f}.",
            f"Move to whoever {subject} {f}.",
            f"Look up the one {past[f]} by {subject}.",
            f"Take the individual {subject} {f}.",
        ]))
        subject = r.choice(["that person", "the person just found", "that individual"])
    clauses.append(r.choice(["Which city do they live in?", "Give me their home city.",
                             "Where does that person live?", "What city is home to them?"]))
    return " ".join(clauses)


def trial(d, i, width):
    # Keep the wording, path labels and reroute position paired across widths.
    r = random.Random(SEED + d * 1000 + i)
    fields = r.choices(EDGES, k=d - 1) + ["city"]
    cities = r.sample(GROUPS["city"], 4)
    pivot = max(0, 2 * d // 3 - 1)
    cut = r.randrange(d - 1)
    names = ["Neri" + chr(97 + j // 26) + chr(97 + j % 26) for j in range(width)]
    reg = dict(zip(names, r.sample([f"P{j}" for j in range(width)], width)))
    start = r.choice(names)
    root = reg[start]
    rest = r.sample([p for p in reg.values() if p != root], d - 1 + d - pivot - 1)
    first = [root] + rest[:d - 1]
    second = first[:pivot + 1] + rest[d - 1:]
    prompts = (question(start, fields),
               paraphrase(random.Random(SEED * 2 + d * 1000 + i), start, fields))
    return reg, prompts, fields, first, second, cities, pivot, cut


def worlds(width, fields, first, second, cities, pivot, cut):
    def path(people, city):
        return list(zip(people, fields, people[1:] + [city], strict=True))
    a, b, c = path(first, cities[0]), path(first, cities[1]), path(second, cities[2])
    grid = Wide(width)
    # Preload an unreachable branch and decoy cities at all nonterminal nodes.
    for event in a + c[pivot + 1:]:
        grid.write(*event)
    for p in first[:-1] + second[pivot + 1:-1]:
        grid.write(p, "city", cities[3])
    yield grid, a
    grid.write(*b[-1])
    yield grid, b
    grid.write(*c[pivot])
    yield grid, c
    p, f, _ = c[cut]
    grid.write(p, f, None)
    yield grid, c[:cut] + [(p, f, "Unknown")]


def evaluate(model, d, width):
    trials = [trial(d, i, width) for i in range(N)]
    items = [(text, t[0]) for t in trials for text in t[1]]
    preds = iter(long_infer(model, items))
    scores = {style: dict(plan=0, same_length=0, rejected=0, tokens=[],
                          path={s: 0 for s in SCENES}, answer={s: 0 for s in SCENES},
                          all_paths=0, all_answers=0) for style in STYLES}
    oracle = dict.fromkeys(SCENES, 0)
    for _, _, fields, first, second, cities, pivot, cut in trials:
        gold = first[0], fields
        plans = {}
        for key, stats in scores.items():
            plan, length = next(preds)
            plans[key] = plan
            stats["tokens"].append(length)
            stats["rejected"] += int(plan is None)
            stats["plan"] += int(plan == gold)
            stats["same_length"] += int(plan is not None and len(plan[1]) == d)
        flags = {key: [True, True] for key in scores}
        variants = worlds(width, fields, first, second, cities, pivot, cut)
        for scene, (grid, expected) in zip(SCENES, variants, strict=True):
            oracle[scene] += int(grid.trace(gold) == expected)
            for key, plan in plans.items():
                actual = grid.trace(plan)
                exact = actual == expected
                answer = bool(actual) and actual[-1][-1] == expected[-1][-1]
                scores[key]["path"][scene] += int(exact)
                scores[key]["answer"][scene] += int(answer)
                flags[key][0] &= exact
                flags[key][1] &= answer
        for key, (paths, answers) in flags.items():
            scores[key]["all_paths"] += int(paths)
            scores[key]["all_answers"] += int(answers)
    for stats in scores.values():
        lengths = stats.pop("tokens")
        stats.update(token_range=[min(lengths), max(lengths)],
                     over_80=sum(n > 80 for n in lengths))
    return dict(reads=d, people=width, reroute_read=pivot + 1,
                gold_paths=oracle, by_style=scores)


def main():
    torch.set_num_threads(2)
    check = parity()
    model = Expanded(MODEL)
    # Control for the helper on inputs accepted by the ordinary interface.
    short = [(question("Neri", [f, "city"]), {"Neri": p}) for p in PERSON for f in EDGES]
    assert [x[0] for x in model.infer(short)] == [x[0] for x in long_infer(model, short)]
    results = []
    for width in WIDTHS:
        for d in DEPTHS:
            row = evaluate(model, d, width)
            results.append(row)
            print(width, d, [(x["plan"], x["all_paths"], x["all_answers"])
                             for x in row["by_style"].values()], row["gold_paths"], flush=True)
    data = dict(seed=SEED, pairs_per_row=N, limit=64, model=MODEL,
                cell_parity_steps=check, short_plan_checks=len(short),
                sha256={f: digest(ROOT / f) for f in (
                    "eval/lengths.py", "weights/cells.json", "weights/extended-11.npz",
                    f"expanded/{MODEL}.npz")}, results=results)
    (ROOT / "results/lengths.json").write_bytes((json.dumps(data, indent=2) + "\n").encode())


if __name__ == "__main__":
    main()
