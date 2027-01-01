# Exact wording overlap in the 1.9 writer challenge

**71 of 72 sets have four reports whose normalized wording is absent from all reference sources.** These sets contain 284 reports, including 11 sets for job and 12 for every other field. All three directed relations retain six actor-first and six target-first sets.

Counting reports individually gives **287 of 288** unmatched reports. One clear job report also occurs in the 1.8 challenge and all three 1.9 training streams. The other three reports in its set have no exact matches. The audit selects by text alone and uses no model predictions.

## Reference coverage

Each row compares all 288 reports with the indicated source. A match counts a panel report once even when the same wording occurs repeatedly. The combined row counts all input rows and removes duplicates when counting templates and matches.

| Reference | Input rows | Distinct templates | Clear matches | Aside matches | Qualified matches | Source matches |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.8 training, seed 11 | 96,000 | 50,924 | 0 | 0 | 0 | 0 |
| 1.8 training, seed 23 | 96,000 | 50,785 | 0 | 0 | 0 | 0 |
| 1.8 training, seed 47 | 96,000 | 50,856 | 0 | 0 | 0 | 0 |
| 1.9 training, seed 11 | 172,800 | 133,945 | 1 | 0 | 0 | 0 |
| 1.9 training, seed 23 | 172,800 | 133,567 | 1 | 0 | 0 | 0 |
| 1.9 training, seed 47 | 172,800 | 133,918 | 1 | 0 | 0 | 0 |
| 1.8 challenge | 192 | 192 | 1 | 0 | 0 | 0 |
| 1.8 stress pairs | 48 | 48 | 0 | 0 | 0 | 0 |
| Pilot | 48 | 48 | 0 | 0 | 0 | 0 |
| **All references combined** | **806,688** | **480,273** | **1** | **0** | **0** | **0** |

## Reproduction

Run `python -B -m eval.overlap19` from the 1.9 experiment directory. The script compares [the blind panel](challenge19/panel.json) against both generators with the seeds and lengths above, [the 1.8 panel](challenge/panel.json), the `PAIRS` constant in [the stress diagnostic](eval/stress18.py) and [the pilot templates](fixtures/pilot-phrasing.json).

The [results file](results/overlap19.json) includes input SHA-256 hashes and counts by source. Its `clean_ids` list retains complete sets. The four lists in `novel_by_kind` retain individually unmatched reports, including those whose siblings matched. All lists follow the original panel order.

## What counts as a match

The 1.8 normalizer case-folds text, treats punctuation as token boundaries and joins tokens with single spaces. It maps the actor to `{p}` and the target or scalar value to `{v}` in the original order. It maps *a* or *an* immediately before an occupation value to `{article}`. The stress pairs use different names, so the audit first replaces their declared actor and target as whole tokens without regard to case. It uses one occupation for all job values in that step to preserve article handling.

An exact match requires identical normalized tokens across the **whole report**. A retained report may still share clauses, vocabulary or sentence structure with training examples. These counts describe the listed references only.
