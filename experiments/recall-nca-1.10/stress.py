"""Matched statements and named comparisons, with independent expected events."""
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

from dialogue import Reader, Session, prior


# In board order. Each row specifies the assertion, comparison, negation,
# question and two alternative values. No model output supplies the labels.
FIELDS = {
    "likes": ("likes {}", "likes the same colour as {}", "doesn't like the same colour as {}",
              "What color does {} like?", "blue", "green"),
    "lives": ("lives in {}", "lives in the same city as {}", "doesn't live in the same city as {}",
              "Where does {} live?", "Perth", "Sydney"),
    "works": ("works as a {}", "has the same job as {}", "doesn't have the same job as {}",
              "What is {}'s job?", "nurse", "pilot"),
    "trusts": ("trusts {}", "trusts the same person as {}", "doesn't trust the same person as {}",
               "Who does {} trust?", "Ravi", "Noel"),
    "helps": ("helps {}", "helps the same person as {}", "doesn't help the same person as {}",
              "Who does {} help?", "Simon", "Bella"),
    "follows": ("follows {}", "follows the same person as {}", "doesn't follow the same person as {}",
                "Who does {} follow?", "Pia", "Omar"),
}
NAMES = [("Léa", "Niko"), ("Mara", "Orla")]


def cases(x, y, field, variant):
    """Only the target sentence changes between explicit and named forms."""
    a, b, c = "Ken", "Lucia", "Zoe"
    _, same, negative, _, *values = FIELDS[field]
    v, other = values[variant], values[1 - variant]

    def fact(source, person, value, relation=field, prefix="", act="report"):
        words = FIELDS[relation][0].format(value)
        return f"{source}: {prefix}{person} {words}.", (act, source, person, relation, value)

    start = fact(a, x, v)
    edit = fact(a, x, other, prefix="Correction, ")
    retract = fact(a, x, v, prefix="I withdraw my claim that ", act="withdraw")
    agree, oppose = fact(c, x, v), fact(c, x, other)
    restore = fact(c, x, other, prefix="I withdraw my claim that ", act="withdraw")
    distractor = fact(c, "Inez", other)
    # Keep distractors in the same family (attributes or relationships).
    second = {"likes": "lives", "lives": "works", "works": "likes",
              "trusts": "helps", "helps": "follows", "follows": "trusts"}[field]
    unrelated = fact(c, x, FIELDS[second][4 + variant], second)
    named = f"{b}: {y} {same.format(x)}."

    for name, before, answer, after in [
        ("Direct", [start], v, []),
        ("Distractors", [start, unrelated, distractor], v, []),
        ("Edit before", [start, edit], other, []),
        ("Edit after", [start], v, [edit]),
        ("Withdraw after", [start], v, [retract]),
        ("Agreement", [start, agree], v, []),
        ("Conflict resolved", [start, oppose, restore], v, []),
        ("Target disagreement", [start], v, [fact(a, y, other)]),
    ]:
        full = fact(b, y, answer)
        yield name, "Explicit", before + [full] + after
        yield name, "Named", before + [(named, full[1])] + after

    # With no valid referent the copy must not be attempted. A negative
    # comparison also must not erase or replace the target's previous report.
    for name, before in [
        ("Missing person", [distractor]),
        ("Missing field", [unrelated, distractor]),
        ("Anchor disagreement", [start, oppose]),
        ("Withdraw before", [start, retract]),
    ]:
        yield name, "Abstain", before + [(named, None)]
    deny = f"{b}: {y} {negative.format(x)}."
    yield "Negated", "Abstain", [fact(b, y, other), start, (deny, None)]


def evaluate(session, turns, y, field):
    expected, actual, errors = [], [], []
    active = defaultdict(dict)
    for i, (text, event) in enumerate(turns, 1):
        if event:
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
    extra = list((Counter(actual) - Counter(expected)).elements())
    missing = list((Counter(expected) - Counter(actual)).elements())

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
    question = FIELDS[field][3].format(y)
    gold = truth.get((y, field), "Unknown")
    try:
        answer = str(session.copy().ask(question)[0])
    except ValueError as error:
        answer = f"Query error: {error}"
    return dict(exact=int(expected == actual), expected_n=len(expected),
                extra_n=len(extra), missing_n=len(missing), errors_n=len(errors),
                board_ok=int(not diff), target_ok=int(gold == answer),
                question=question, gold=gold, answer=answer,
                text=[s for s, _ in turns], expected=expected, actual=actual,
                extra=extra, missing=missing, errors=errors, board_diff=diff)


def trials(seeds):
    for seed in seeds:
        for version, factory in (("1.9", prior.Session), ("1.10", Session)):
            reader = Reader(seed)
            for i, field in enumerate(FIELDS):
                for variant in (0, 1):
                    x, y = NAMES[(i // 3 + variant) % 2]
                    for scenario, form, turns in cases(x, y, field, variant):
                        result = evaluate(factory(reader), turns, y, field)
                        yield dict(version=version, seed=seed, scenario=scenario, form=form,
                                   field=field, anchor=x, target=y, **result)


def summarize(rows):
    groups = defaultdict(list)
    for row in rows:
        for scenario, form in [(row["scenario"], row["form"]), ("All", row["form"]), ("All", "All")]:
            groups[scenario, form, row["version"]].append(row)
    for scenario, form, version in sorted(groups, key=lambda k: (k[0] != "All", k[0], k[1])):
        group = groups[scenario, form, version]
        sums = {k: sum(r[k] for r in group) for k in
                ("exact", "expected_n", "extra_n", "missing_n", "errors_n", "board_ok", "target_ok")}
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
