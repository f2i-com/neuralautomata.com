"""Paired outgoing questions. Expected paths come only from the scripted reports."""
import csv
import json
from collections import defaultdict
from pathlib import Path
from typing import NamedTuple

from dialogue import Reader, Session, prior


VERBS = ("trusts", "follows", "helps")
NAMES = ("Lance", "Mara", "Iris", "Jules", "Niko", "Rafi")


class Fact(NamedTuple):
    person: str
    field: str
    value: str
    speaker: str = "Ken"
    edit: bool = False

    def text(self):
        prefix = "Correction, " if self.edit else ""
        return f"{self.speaker}: {prefix}{self.person} {self.field} {self.value}."


def question(verbs):
    subject = "the person " * (len(verbs) - 1) + NAMES[0]
    words = " ".join((*verbs[:-1], verbs[-1][:-1]))
    return f"Who does {subject} {words}?"


def expected_path(facts, verbs):
    graph = defaultdict(dict)
    for f in facts:
        graph[f.person, f.field][f.speaker] = f.value
    path = []
    person = NAMES[0]
    for verb in verbs:
        values = set(graph[person, verb].values())
        if not values:
            answer = "Unknown"
        elif len(values) > 1:
            answer = "Conflict"
        else:
            answer = next(iter(values))
        path.append((person, verb, answer))
        if len(values) != 1:
            break
        person = answer
    return path


def feed(session, facts):
    writes = []
    for i, f in enumerate(facts):
        for row in session.feed(f.text()):
            writes.append((i, row["act"], row["person"], row["relation"],
                           row["value"], row["source"], row["error"]))
    expected = [(i, "report", f.person, f.field, f.value, f.speaker, "") for i, f in enumerate(facts)]
    if writes != expected:
        raise AssertionError(f"Unexpected setup writes: {writes!r}, expected {expected!r}")


def ask(session, text):
    try:
        return str(session.ask(text)[0])
    except ValueError as error:
        return f"Query error: {error}"


def probe(session, scenario, facts, verbs):
    path = expected_path(facts, verbs)
    first, gold = path[0][2], path[-1][2]
    short, full = question(verbs[:1]), question(verbs)
    direct = ask(session.copy(), short)
    answer = ask(session, full)
    # 1.10 exposes no multi-hop trace. Keep that score blank for the baseline.
    visits = actions = decisions = trace_ok = policy_ok = None
    if hasattr(session, "last_hops"):
        visits = [(h["person"], h["relation"], h["answer"]) for h in session.last_hops]
        actions = [h["action"] for h in session.last_hops]
        decisions = [h["decision"] for h in session.last_hops]
        final = "stop" if gold in ("Unknown", "Conflict") else "answer"
        plan = ["continue"] * (len(path) - 1) + [final]
        trace_ok = int(visits == path and actions == plan)
        policy_ok = int(decisions == plan)
    return dict(scenario=scenario, question=full, gold=gold, answer=answer,
                correct=int(answer == gold), control=short, first=first,
                direct=direct, direct_ok=int(direct == first),
                wrong_first=int(answer == first and answer != gold),
                trace_ok=trace_ok, policy_ok=policy_ok, text=[f.text() for f in facts],
                path=path, visits=visits, actions=actions, decisions=decisions)


def other(verb, candidate):
    return candidate if candidate != verb else VERBS[(VERBS.index(verb) + 1) % 3]


def contrasts(factory, reader, verbs):
    # Omit the penultimate edge. Both its possible destinations already have
    # known, different answers. Wrong fields at Lance and Mara are distractors.
    n = len(verbs)
    path = [Fact(NAMES[i], verbs[i], NAMES[i + 1]) for i in range(n - 1)]
    bridge = path.pop()
    last = Fact(NAMES[n - 1], verbs[-1], "Vera")
    setup = path + [last, Fact("Cora", verbs[-1], "Bella"),
                    Fact("Lance", other(verbs[0], verbs[-1]), "Nora"),
                    Fact("Mara", other(verbs[1], verbs[0]), "Ezra")]
    live = factory(reader)
    feed(live, setup)
    yield probe(live.copy(), "Missing", setup, verbs)

    # Ask the full question, then branch from that same queried state.
    feed(live, [bridge])
    base = setup + [bridge]
    yield probe(live, "Original", base, verbs)
    for scenario, change in [
        ("Reroute", bridge._replace(value="Cora", edit=True)),
        ("Final edit", last._replace(value="Otis", edit=True)),
        ("Dispute", bridge._replace(value="Cora", speaker="Zoe")),
    ]:
        branch = live.copy()
        feed(branch, [change])
        yield probe(branch, scenario, base + [change], verbs)

    # Supply just two people and enough edges for the requested alternating walk.
    # On odd depths the correct endpoint is also the first answer.
    cycle = list(dict.fromkeys(Fact(NAMES[i % 2], v, NAMES[1 - i % 2])
                               for i, v in enumerate(verbs)))
    loop = factory(reader)
    feed(loop, cycle)
    yield probe(loop, "Cycle", cycle, verbs)


def trials(seeds):
    for seed in seeds:
        for version, factory in (("1.10", prior.Session), ("1.11", Session)):
            reader = Reader(seed)
            for depth in range(2, 7):
                for start in range(3):
                    for style, step in (("Repeated", 0), ("Mixed", 1 if depth % 2 else -1)):
                        verbs = tuple(VERBS[(start + i * step) % 3] for i in range(depth))
                        for result in contrasts(factory, reader, verbs):
                            yield dict(version=version, seed=seed, hops=depth, style=style,
                                       verbs=" ".join(verbs), **result)


def summarize(rows):
    groups = defaultdict(list)
    for row in rows:
        for key in ("all", "hops", "style", "scenario"):
            groups[key, row.get(key, "All"), row["version"]].append(row)
    for (group, name, version), subset in sorted(groups.items()):
        sums = {k: sum(r[k] for r in subset) for k in ("correct", "direct_ok", "wrong_first")}
        for k in ("trace_ok", "policy_ok"):
            sums[k] = None if subset[0][k] is None else sum(r[k] for r in subset)
        yield dict(group=group, name=name, version=version, trials=len(subset), **sums)


def write_csv(name, rows):
    path = Path(__file__).resolve().parent / "results" / name
    path.parent.mkdir(exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        for row in rows:
            writer.writerow({k: json.dumps(v, ensure_ascii=False) if isinstance(v, list) else v
                             for k, v in row.items()})


if __name__ == "__main__":
    results = list(trials(range(1, 6)))
    summary = list(summarize(results))
    write_csv("chain_stress_cases.csv", results)
    write_csv("chain_stress.csv", summary)
    for row in summary:
        if row["group"] == "all":
            print(row)
