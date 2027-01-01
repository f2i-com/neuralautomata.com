"""Paired 1.10/1.11 checks of symmetric comparisons and delayed evidence."""
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

from dialogue import Reader, Session, prior


# Board order. Singular assertion, plural comparison, question and values.
FIELDS = {
    "likes": ("likes {}", "like the same colour", "What color does {} like?", "blue", "green"),
    "lives": ("lives in {}", "live in the same city", "Where does {} live?", "Perth", "Sydney"),
    "works": ("works as a {}", "have the same job", "What is {}'s job?", "nurse", "pilot"),
    "trusts": ("trusts {}", "trust the same person", "Who does {} trust?", "Ravi", "Noel"),
    "helps": ("helps {}", "help the same person", "Who does {} help?", "Simon", "Bella"),
    "follows": ("follows {}", "follow the same person", "Who does {} follow?", "Pia", "Omar"),
}
SECOND = {"likes": "lives", "lives": "works", "works": "likes",
          "trusts": "helps", "helps": "follows", "follows": "trusts"}
X, Y, Z = "Rafi", "Edda", "Niko"


def cases(field, reverse):
    """A turn is its text and a possibly empty sequence of expected writes."""
    a, b, c = "Ken", "Lucia", "Zoe"
    _, predicate, _, *values = FIELDS[field]
    v, other = values[reverse], values[1 - reverse]

    def fact(source, person, value, relation=field, prefix="", act="report"):
        words = FIELDS[relation][0].format(value)
        event = act, source, person, relation, value
        return f"{source}: {prefix}{person} {words}.", [event]

    def names(x, y):
        return f"{y} and {x}" if reverse else f"{x} and {y}"

    def emit(turn, *reports):
        # Only the original text goes to feed(). Later reports are labels.
        text, expected = turn
        return text, expected + [event for _, events in reports for event in events]

    pair = names(X, Y)
    pending = f"{b}: {pair} {predicate}.", []
    second_pair = f"{c}: {names(Y, Z)} {predicate}.", []
    start = fact(a, X, v)
    copy = fact(b, Y, v)
    edit = fact(a, X, other, prefix="Correction, ")
    changed = fact(b, Y, other)
    third = fact(c, Z, v)
    dissent = fact(c, X, other)
    withdrawal = fact(c, X, other, prefix="I withdraw my claim that ", act="withdraw")
    distractor = fact(c, "Inez", other)
    second = SECOND[field]
    unrelated = fact(c, X, FIELDS[second][3 + reverse], second)

    # Matched controls replace the comparison with a fully stated report.
    for scenario, before, derived, after in [
        ("Direct", [start], copy, []),
        ("Distractors", [start, unrelated, distractor], copy, []),
        ("Edit before", [start, edit], changed, []),
        ("Edit after", [start], copy, [edit]),
    ]:
        yield scenario, "Explicit", before + [derived] + after
        yield scenario, "Immediate", before + [emit(pending, derived)] + after

    # The two longer explicit controls express the same final facts in
    # separate turns. The deferred versions must emit on the evidence turn.
    yield "Chain", "Explicit", [start, copy, third]
    yield "Chain", "Deferred", [second_pair, pending, emit(start, copy, third)]
    yield "Dispute resolved", "Explicit", [start, dissent, withdrawal, copy]
    yield "Dispute resolved", "Deferred", [start, dissent, pending, emit(withdrawal, copy)]
    yield "Evidence later", "Deferred", [pending, emit(start, copy)]
    yield "Other endpoint", "Deferred", [
        pending, unrelated, distractor, emit(fact(a, Y, v), fact(b, X, v))]
    yield "Other speaker tries to cancel", "Deferred", [
        pending, (f"{c}: I take that back.", []), emit(start, copy)]

    # The comparison should add no report in any of these conversations.
    yield "Both unknown", "No transfer", [pending]
    yield "Unrelated evidence", "No transfer", [pending, unrelated, distractor]
    yield "Both agree", "No transfer", [start, fact(c, Y, v), pending]
    yield "Both differ", "No transfer", [start, fact(c, Y, other), pending]
    yield "Disputed", "No transfer", [start, dissent, pending]
    yield "Speaker cancels", "No transfer", [pending, (f"{b}: I take that back.", []), start]
    yield "Negated", "No transfer", [(f"{b}: {pair} don't {predicate}.", []), start]
    yield "Uncertain", "No transfer", [start, (f"{b}: Maybe {pair} {predicate}.", [])]
    yield "Question", "No transfer", [(f"{b}: Do {pair} {predicate}?", []), start]
    yield "Weak evidence", "No transfer", [pending, (f"{a}: Maybe {X} {FIELDS[field][0].format(v)}.", [])]


def event_key(event):
    # A withdrawal removes the speaker's addressed report. 1.10 echoes the
    # quoted value, 1.11 returns an empty string. Keep both raw traces below.
    return event[:-1] if event[1] == "withdraw" else event


def evaluate(session, turns, people, field):
    expected, actual, errors = [], [], []
    active = defaultdict(dict)
    for i, (text, events) in enumerate(turns, 1):
        for event in events:
            expected.append((i, *event))
            act, source, person, relation, value = event
            slot = active[person, relation]
            if act == "withdraw":
                removed = slot.pop(source)
                assert removed == value
            else:
                slot[source] = value
        for line in session.feed(text):
            if line["error"]:
                errors.append((i, line["error"]))
            elif line["act"] in ("report", "withdraw"):
                actual.append((i, line["act"], line["source"], line["person"],
                               line["relation"], line["value"]))
    gold_events = list(map(event_key, expected))
    seen_events = list(map(event_key, actual))
    extra = list((Counter(seen_events) - Counter(gold_events)).elements())
    missing = list((Counter(gold_events) - Counter(seen_events)).elements())

    truth = {}
    for address, sources in active.items():
        values = set(sources.values())
        if values:
            truth[address] = next(iter(values)) if len(values) == 1 else "Conflict"
    board = {(who, rel): str(v) for who, row in zip(session.people, session.board())
             for rel, v in zip(FIELDS, row) if v != "Unknown"}
    diff = [(p, r, truth.get((p, r), "Unknown"), board.get((p, r), "Unknown"))
            for p, r in sorted(truth.keys() | board.keys())
            if truth.get((p, r)) != board.get((p, r))]
    probes = []
    for person in people:
        question = FIELDS[field][2].format(person)
        try:
            answer = str(session.copy().ask(question)[0])
        except ValueError as error:
            answer = f"Query error: {error}"
        probes.append((question, truth.get((person, field), "Unknown"), answer))
    return dict(exact=int(gold_events == seen_events), expected_n=len(expected),
                extra_n=len(extra), missing_n=len(missing), errors_n=len(errors),
                board_ok=int(not diff), target_ok=sum(gold == ans for _, gold, ans in probes),
                target_n=len(probes), probes=probes, text=[s for s, _ in turns],
                expected=expected, actual=actual, extra=extra, missing=missing,
                errors=errors, board_diff=diff)


def trials(seeds):
    for seed in seeds:
        for version, factory in (("1.10", prior.Session), ("1.11", Session)):
            reader = Reader(seed)
            for field in FIELDS:
                for reverse in (0, 1):
                    for scenario, form, turns in cases(field, reverse):
                        people = (X, Y, Z) if scenario == "Chain" else (X, Y)
                        result = evaluate(factory(reader), turns, people, field)
                        yield dict(version=version, seed=seed, scenario=scenario, form=form,
                                   field=field, variant=reverse, **result)


def summarize(rows):
    groups = defaultdict(list)
    for row in rows:
        for scenario, form in [(row["scenario"], row["form"]), ("All", row["form"]), ("All", "All")]:
            groups[scenario, form, row["version"]].append(row)
    for scenario, form, version in sorted(groups, key=lambda k: (k[0] != "All", k[0], k[1])):
        group = groups[scenario, form, version]
        sums = {k: sum(r[k] for r in group) for k in
                ("exact", "expected_n", "extra_n", "missing_n", "errors_n",
                 "board_ok", "target_ok", "target_n")}
        yield dict(scenario=scenario, form=form, version=version, trials=len(group), **sums)


def write_csv(name, rows):
    path = Path(__file__).resolve().parent / "results" / name
    path.parent.mkdir(exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        for r in rows:
            writer.writerow({k: json.dumps(v, ensure_ascii=False) if isinstance(v, list) else v
                             for k, v in r.items()})


if __name__ == "__main__":
    results = list(trials(range(1, 6)))
    summary = list(summarize(results))
    write_csv("stress_cases.csv", results)
    write_csv("stress.csv", summary)
    for row in summary:
        if row["scenario"] == "All":
            print(row)
