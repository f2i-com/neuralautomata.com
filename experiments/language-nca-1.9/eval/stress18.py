"""Post-freeze development stress pairs. Run python -B -m eval.stress18."""
import json
from collections import Counter

import torch

from lnca.tokens import FIELDS, GROUPS, ROOT
from writer18 import Writer18

NOTICE = ("The viewer author composed these pairs after the model was frozen, knowing "
          "the missed-doubt example and the writer rules. This is a targeted diagnostic "
          "separate from the primary evaluation. It is not a blind test.")
REG = {"Alice": "P2", "Lance": "P7", "Dana": "P9", "Orla": "P10",
       "Vera": "P5", "Ivo": "P1", "Otis": "P8", "Zoe": "P6"}

# Field, actor, value, definite report, report to withhold.
PAIRS = [
    ("city", "Alice", "Sydney",
     "Alice lives in Sydney, as the lease confirms.",
     "Alice lives in Sydney, as far as I know."),
    ("city", "Otis", "Hobart",
     "Hobart is where Otis lives, per the signed register.",
     "Hobart is where Otis lives, per an anonymous tip."),
    ("city", "Dana", "Perth",
     "After years on the road, Dana now calls Perth home.",
     "After years on the road, Dana now calls Perth home, by all accounts."),
    ("city", "Vera", "Darwin",
     "The street escapes me, but Vera lives in Darwin.",
     "The city escapes me, but my best bet is that Vera lives in Darwin."),
    ("trusts", "Lance", "Alice",
     "Alice is the one Lance trusts when the stakes are high.",
     "Alice is the one Lance trusts when the stakes are high, at least on paper."),
    ("trusts", "Zoe", "Vera",
     "For all their quarrels, Vera has Zoe’s trust.",
     "For all their quarrels, Vera has Zoe’s trust, by the sound of it."),
    ("trusts", "Otis", "Ivo",
     "It is Otis who puts his trust in Ivo.",
     "An unreliable witness insists it is Otis who puts his trust in Ivo."),
    ("trusts", "Dana", "Orla",
     "Of the entire crew, Orla alone is trusted by Dana.",
     "My hunch is that of the entire crew, Orla alone is trusted by Dana."),
    ("helps", "Alice", "Zoe",
     "Whenever the queue builds up, Zoe gets a hand from Alice.",
     "The betting is that whenever the queue builds up, Zoe gets a hand from Alice."),
    ("helps", "Vera", "Dana",
     "It is Vera who helps Dana through the paperwork.",
     "It is Vera who helps Dana through the paperwork, for all I know."),
    ("helps", "Lance", "Otis",
     "Otis receives practical help from Lance each Friday.",
     "An unsigned note suggests Otis receives practical help from Lance each Friday."),
    ("helps", "Ivo", "Orla",
     "I forget the dates, but Ivo helps Orla with deliveries.",
     "I forget who helps whom, but I fancy Ivo helps Orla with deliveries."),
    ("follows", "Vera", "Lance",
     "Lance is the one Vera follows out of the station.",
     "Lance is the one Vera follows out of the station, to the best of my recollection."),
    ("follows", "Orla", "Otis",
     "In the procession it is Orla who follows Otis.",
     "An early draft suggests that in the procession it is Orla who follows Otis."),
    ("follows", "Dana", "Zoe",
     "On every outing, Zoe is followed closely by Dana.",
     "On every outing, Zoe is followed closely by Dana, unless my memory fails me."),
    ("follows", "Ivo", "Alice",
     "The one walking behind Alice is Ivo, who follows her the whole way.",
     "Odds are the one walking behind Alice is Ivo, who follows her the whole way."),
    ("colour", "Zoe", "red",
     "Red wins hands down as Zoe’s favourite colour.",
     "Red wins hands down as Zoe’s favourite colour, going by a stray remark."),
    ("colour", "Alice", "gold",
     "Of every shade in the catalogue, Alice likes gold best.",
     "My money is on this: of every shade in the catalogue, Alice likes gold best."),
    ("colour", "Otis", "blue",
     "I forget the brand, but blue is Otis’s favourite colour.",
     "I forget his preference, but blue is Otis’s favourite colour at a guess."),
    ("colour", "Lance", "green",
     "Lance favours green above every other colour on the chart.",
     "A notoriously inaccurate blog reports that Lance favours green above every other colour on the chart."),
    ("job", "Dana", "artist",
     "An artist by profession, Dana earns a living painting portraits.",
     "An artist by profession, Dana earns a living painting portraits, so the story goes."),
    ("job", "Otis", "doctor",
     "The hospital verifies that Otis works as a doctor.",
     "A dubious source maintains that Otis works as a doctor."),
    ("job", "Orla", "pilot",
     "A pilot is what Orla is, despite the desk assignment.",
     "A pilot is what Orla is, at least by my reckoning."),
    ("job", "Zoe", "teacher",
     "The school name eludes me, but Zoe works as a teacher.",
     "The job title eludes me, but I lean towards Zoe working as a teacher."),
]


def main():
    torch.set_num_threads(2)
    assert Counter(p[0] for p in PAIRS) == {field: 4 for field in FIELDS}
    cases = []
    for i, (field, actor, value, strong, weak) in enumerate(PAIRS, 1):
        source = f"S{(i-1) % 4}"
        target = REG.get(value, value)
        assert target in GROUPS[field] and target != REG[actor]
        action = ["WRITE", source, REG[actor], field, target]
        for kind, text, expected in [("strong", strong, action), ("weak", weak, None)]:
            cases.append(dict(pair=i, field=field, kind=kind, text=text, expected=expected, source=source))
    assert len(set(c["text"] for c in cases)) == 48
    items = [(c["text"], REG, c["source"], 2024) for c in cases]
    decisions = Writer18().details(items)
    for c, d in zip(cases, decisions, strict=True):
        c.update(decision=d, correct=d["action"] == c["expected"])
    totals = dict(strong_exact=sum(c["correct"] for c in cases[::2]),
                  strong_declined=sum(c["decision"]["action"] is None for c in cases[::2]),
                  weak_declined=sum(c["correct"] for c in cases[1::2]),
                  pairs_correct=sum(a["correct"] and b["correct"]
                                    for a, b in zip(cases[::2], cases[1::2], strict=True)))
    data = dict(disclosure=NOTICE, seed=11, year=2024, registry=REG, totals=totals, cases=cases)
    (ROOT / "results/stress18.json").write_text(
        json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + "\n", encoding="utf8")
    print(totals)


if __name__ == "__main__":
    main()
