"""Paired language controls for the 1.8 and 1.9 dialogue APIs."""
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

from dialogue import Reader, Session, prior


ROOT = Path(__file__).resolve().parent
# Board column order. Each predicate has a positive and a negative surface form.
FIELDS = {
    "likes": ("likes {}", "doesn't like {}", "What color does {} like?", "blue", "green"),
    "lives": ("lives in {}", "doesn't live in {}", "Where does {} live?", "Perth", "Sydney"),
    "works": ("works as a {}", "doesn't work as a {}", "What is {}'s job?", "nurse", "pilot"),
    "trusts": ("trusts {}", "doesn't trust {}", "Who does {} trust?", "Ravi", "Noel"),
    "helps": ("helps {}", "doesn't help {}", "Who does {} help?", "Simon", "Bella"),
    "follows": ("follows {}", "doesn't follow {}", "Who does {} follow?", "Pia", "Omar"),
}
PAIRS = [("Jules", "Saskia"), ("Adán", "Mirel"), ("Tasha", "Galen"),
         ("Inés", "Torin"), ("Frey", "Anouk"), ("Ishan", "Lotte")]


def say(speaker, text, *facts):
    return f"{speaker}: {text}.", [(speaker, *f) for f in facts]


def cases(x, y, field, second, variant):
    """Hold the people, values and intended reports fixed within each contrast."""
    a, b = "Ken", "Lucia"
    pos, neg, _, *values = FIELDS[field]
    v, other = values[variant], values[1 - variant]
    pred = pos.format(v)
    left, right = (x, field, v), (y, field, v)
    start = say(a, f"{x} {pred}", left)
    full = say(b, f"{y} {pred}", right)
    reply = say(b, f"So does {y}", right)

    for name, ending in (
        ("Single full", f" and {y} {pred}"),
        ("Single so", f" and so does {y}"),
        ("Single too", f" and {y} does too"),
        ("Single as", f", as does {y}"),
    ):
        yield name, [say(a, f"{x} {pred}{ending}", left, right)]

    w = FIELDS[second][3 + variant]
    both = f"both {pred} and " + FIELDS[second][0].format(w)
    pair = [left, (x, second, w), right, (y, second, w)]
    yield "Pair full", [say(a, f"{x} {both}, and {y} {both}", *pair)]
    yield "Pair so", [say(a, f"{x} {both}, and so does {y}", *pair)]

    yield "Reply full", [start, full]
    yield "Reply so", [start, reply]
    yield "Reply too", [start, say(b, f"{y} does too", right)]
    yield "Reply name", [start, say(b, f"{y} too", right)]
    yield "Negative full", [start, say(b, f"{y} {neg.format(v)}")]
    yield "Negative reply", [start, say(b, f"{y} doesn't")]
    yield "Negative inline", [say(a, f"{x} {pred}, but {y} doesn't", left)]

    for form, continuation in (("full", full), ("so", reply)):
        # An edit to X must leave Y's earlier report intact.
        change = say(a, f"Correction, {x} {pos.format(other)}", (x, field, other))
        yield "Correction " + form, [start, continuation, change]
        # Ken and Lucia now disagree on Y. A mistaken source would mask this.
        dissent = say(a, f"{y} {pos.format(other)}", (y, field, other))
        yield "Dissent " + form, [start, continuation, dissent]


def evaluate(g, turns, y, field):
    expected, reports, errors = [], [], []
    ledger = defaultdict(dict)
    for turn, (text, facts) in enumerate(turns, 1):
        for speaker, who, rel, value in facts:
            expected.append((turn, speaker, who, rel, value))
            ledger[who, rel][speaker] = value
        for line in g.feed(text):
            if line["error"]:
                errors.append((turn, line["error"]))
            elif line["act"] == "report":
                reports.append((turn, line["source"], line["person"],
                                line["relation"], line["value"]))
    truth = {}
    for key, sources in ledger.items():
        values = set(sources.values())
        truth[key] = next(iter(values)) if len(values) == 1 else "Conflict"
    extra = list((Counter(reports) - Counter(expected)).elements())
    missing = list((Counter(expected) - Counter(reports)).elements())

    # board() routes on its own copy. Each language probe gets an independent copy.
    board = {(who, rel): str(v) for who, row in zip(g.people, g.board())
             for rel, v in zip(FIELDS, row) if v != "Unknown"}
    differences = [(p, r, truth.get((p, r), "Unknown"), board.get((p, r), "Unknown"))
                   for p, r in sorted(truth.keys() | board.keys())
                   if truth.get((p, r)) != board.get((p, r))]
    probes = []
    for r in FIELDS:
        if r == field or (y, r) in truth:
            q = FIELDS[r][2].format(y)
            try:
                answer = str(g.copy().ask(q)[0])
            except ValueError as e:
                answer = f"Query error: {e}"
            probes.append((q, truth.get((y, r), "Unknown"), answer))
    return dict(exact=int(not extra and not missing), expected_n=len(expected),
                missing_n=len(missing), extra_n=len(extra), board_ok=int(not differences),
                target_ok=sum(gold == ans for _, gold, ans in probes), target_n=len(probes),
                text=[s for s, _ in turns], expected=expected, reports=reports, extra=extra,
                missing=missing, board_diff=differences, probes=probes, errors=errors)


def trials(seeds):
    fields = list(FIELDS)
    for seed in seeds:
        for version, factory in (("1.8", prior.Session), ("1.9", Session)):
            reader = Reader(seed)
            for i, field in enumerate(fields):
                for variant in range(2):
                    x, y = PAIRS[(i + variant) % len(PAIRS)]
                    second = fields[(i + 3) % len(fields)]
                    for form, turns in cases(x, y, field, second, variant):
                        result = evaluate(factory(reader), turns, y, field)
                        yield dict(version=version, seed=seed, form=form, field=field,
                                   x=x, y=y, **result)


def summarize(rows):
    groups = defaultdict(list)
    for row in rows:
        groups[row["form"], row["version"]].append(row)
    for row in rows:
        groups["All", row["version"]].append(row)
    for (form, version), group in groups.items():
        sums = {k: sum(r[k] for r in group) for k in
                ("exact", "expected_n", "missing_n", "extra_n", "board_ok", "target_ok", "target_n")}
        yield dict(form=form, version=version, trials=len(group), **sums)


def write_csv(name, rows):
    path = ROOT / "results" / name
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
        if row["form"] == "All":
            print(row)
