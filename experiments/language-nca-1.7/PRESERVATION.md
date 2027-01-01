# Do standard reads still work?

Both readers followed the correct path on every standard question. Language NCA 1.7 also recovered the earlier path on all 600 dated versions after an edit changed the current answer.

| Test | 1.6 | 1.7 |
|---|---:|---:|
| Correct on all four evidence states | 600/600 | 600/600 |
| Correct when the middle verb varies | 2,700/2,700 | 2,700/2,700 |
| Correct earlier path and year, with a ticket number | Unavailable | 600/600 |

## What counted as correct

The [replay script](eval/preservation17.py) gives the reader a question and a registry of names. It compares the predicted start and ordered fields with the expected plan. It then runs the predicted plan through [the dialogue executor](chat.py) on the cellular grid. Every step must match the reference person, field, value and sources. A current question must have no year.

The [paired worlds](eval/worlds.py) include 100 questions at each depth from one to six reads. Each question runs on the original reports and on three independent edits. The first edit replaces the first report so the answer changes. The second retracts a report along the original path, which must stop at *Unknown*. The third introduces disagreement from a second source, which must stop the reader at *Conflict* with both sources. Each reader matched all 2,400 paths.

The middle-verb test asks three questions about each of 900 fixed sets of reports. Only the middle relationship changes. Each of the three four-read paths leads to a different city. Skipping that relationship leads to a fourth city.

## A year and a ticket number

The dated control reuses each changed history. The original reports take effect in 2011 and the replacement takes effect in 2016. Each question starts with “For ticket 2020, as of 2012,” followed by the original wording. The [history replay](history17.py) receives both sets of reports and the year predicted by 1.7. Using the ticket number or the current state would give the changed answer.

Credit requires the exact year 2012, the correct plan and the full original path. The reader passed 100/100 at each depth. The wording and years are fixed across all 600 questions. This control checks that one date expression works across different paths. It cannot establish how reliably the reader handles unfamiliar wording.

Run `python -B -m eval.preservation17` from the experiment directory to regenerate the [counts by depth and failure lists](results/preservation17.json). The standard questions use the original [protocol](eval/protocol.json) and generation seeds.
