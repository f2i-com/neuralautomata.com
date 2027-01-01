"""Does asking a question change the next answer? Run python -B dialogue.py.

Each query takes nine ticks (name, likes, seven blanks). Live sessions keep
all query-induced state. Branch sessions answer the identical question on
a fork, then advance the saved state by nine *silent* ticks instead. This
preserves elapsed time and continuous mixing of the slow fields. Neither
session resets to an empty state after the initial four statements. Use
--retention to test reset-trained weights and save dialogue_retention.csv.
"""
import argparse
import csv
from pathlib import Path
from statistics import mean

import torch
from model import load_model

ROOT = Path(__file__).resolve().parent
TASKS = ("repeat", "cycle", "cycle_edits")
GROUPS = ("familiar_ids", "new_ids")
STOPS = (4, 16, 64, 128)


def advance(net, state, *tokens):
    for token in tokens:
        state = net.step(state, token)
    return state


def stack(*states):
    return tuple(torch.cat(parts) for parts in zip(*states))


def query(net, state, ids):
    return advance(net, state, ids, torch.full_like(ids, 20), *([None]*7))


@torch.inference_mode()
def run(path):
    net = load_model(path).cpu().eval()
    # Six matched cells in the test design, each with four rotations of
    # the initial colours. All three tasks start with four distinct values.
    names = torch.tensor([[0, 1, 2, 3], [6, 7, 8, 9]]).repeat_interleave(4, 0).repeat(3, 1)
    values = ((torch.arange(4)[:, None] + torch.arange(4)) % 4).repeat(6, 1)
    n = len(names)
    live = net.initial(n)
    for i in range(4):
        live = advance(net, live, names[:, i], torch.full((n,), 20), values[:, i]+16)
    branch = live
    correct = []
    rows = []
    start = 0
    for tick in range(128):
        if tick and tick % 8 == 0:
            # Only the third task continues to receive statements. Each
            # revision changes exactly one person's current colour.
            who = (tick//8-1) % 4
            values[16:, who] = (values[16:, who]+1) % 4
            def revise(state):
                tail = tuple(s[16:] for s in state)
                changed = advance(net, tail, names[16:, who],
                                  torch.full((8,), 20), values[16:, who]+16)
                return stack(tuple(s[:16] for s in state), changed)
            live, branch = revise(live), revise(branch)

        pos = torch.full((n,), tick % 4)
        pos[:8] = 0
        ids = names[torch.arange(n), pos]
        expected = values[torch.arange(n), pos]
        # One batched evaluation includes both active reads and the silent
        # continuation for the branch. Token 21 is the zero pulse.
        state = stack(live, branch, branch)
        state = advance(net, state, torch.cat((ids, ids, torch.full((n,), 21))),
                        torch.cat((torch.full((n*2,), 20), torch.full((n,), 21))), *([None]*7))
        result = net.read(state).argmax(-1).view(3, n)[:2]
        live = tuple(s[:n] for s in state)
        branch = tuple(s[2*n:] for s in state)
        correct.append((result == expected).view(2, 3, 2, 4))
        if tick == 0:
            assert torch.equal(result[0], result[1])
        if tick+1 not in STOPS:
            continue

        # Read each identity directly on independent forks. These probes do
        # not change either continuing session. Shape is mode, task, cohort,
        # colour rotation and queried person.
        probe = tuple(s.repeat_interleave(4, 0) for s in stack(live, branch))
        tested = query(net, probe, names.flatten().repeat(2))
        outcomes = (net.read(tested).argmax(-1) == values.flatten().repeat(2)).view(2, 3, 2, 4, 4)
        history = torch.stack(correct)
        for m, mode in enumerate(("live", "branch")):
            for task, label in enumerate(TASKS):
                for cohort, tag in enumerate(GROUPS):
                    active = history[:, m, task, cohort]
                    check = outcomes[m, task, cohort]
                    rows.append(dict(mode=mode, task=label, cohort=tag, questions=tick+1,
                                     revisions=tick//8 if task == 2 else 0,
                                     running=float(active.double().mean()),
                                     interval=float(active[start:].double().mean()),
                                     last_four=float(active[-4:].double().mean()),
                                     intact_session=float(active.all(0).double().mean()),
                                     probe=float(check.double().mean()),
                                     all_four=float(check.all(1).double().mean()),
                                     first=float(check[:, 0].double().mean()),
                                     others=float(check[:, 1:].double().mean())))
        start = tick+1
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    select=parser.add_mutually_exclusive_group()
    select.add_argument("--retention", action="store_true", help="Use runs/retention and separate output")
    select.add_argument("--extra", choices=['rehearsal','clipped','sparse','extended'], help="Use repeated-question training")
    args = parser.parse_args()
    torch.set_num_threads(2)
    group = "retention" if args.retention else "primary"
    output = "dialogue_retention.csv" if args.retention else "dialogue.csv"
    if args.extra:
        group=args.extra
        output=f"dialogue_{group}.csv"
    paths = sorted((ROOT/('reading' if args.extra else 'runs')/group).glob("*.pt"))
    if group=='extended':
        paths=sorted((ROOT/'extended/sparse').glob('*.pt'))
    assert len(paths) == 5
    records = []
    for path in paths:
        records.append(run(path))
        print(path.name, "complete", flush=True)
    rows = []
    for points in zip(*records):
        row = dict(checkpoints=len(points), sessions=len(points)*4)
        for k in points[0]:
            values = [r[k] for r in points]
            if k in ("mode", "task", "cohort", "questions", "revisions"):
                assert len(set(values)) == 1
                row[k] = values[0]
            else:
                row[k] = mean(values)
        rows.append(row)
        if row["questions"] == 128:
            print(row["mode"], row["task"], row["cohort"],
                  {k: round(row[k], 5) for k in ("running", "last_four", "probe", "all_four")})
    with (ROOT/output).open("w", encoding="utf8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=rows[0])
        writer.writeheader()
        writer.writerows(rows)


if __name__ == "__main__":
    main()
