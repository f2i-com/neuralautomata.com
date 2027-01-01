# Training overlap in the blind two-claim panel

All 48 sets qualify for `clean_ids`. The 240 whole reports remain distinct after normalization. None matched a training report. Each stream contained all nine distinct fact templates, covering both underlying claims in every set.

| Seed | Training reports | Matched whole reports | Seen fact fragments |
| --- | ---: | ---: | ---: |
| 11 | 107,400 | 0 / 240 | 96 / 96 |
| 23 | 107,635 | 0 / 240 | 96 / 96 |
| 47 | 107,568 | 0 / 240 | 96 / 96 |
| All streams | 322,603 | 0 / 240 | 96 / 96 |

The last row sums the training draws across seeds and counts each matching panel item once.

## Reproduction

Run `python -B -m eval.overlap110` from the experiment directory after all three writer fits finish. The audit reads `challenge110/panel.json` and `results/fit-writer110-{seed}.json` for seeds 11, 23 and 47. It writes `results/overlap110.json`. No model weights or predictions are required.

The audit replays `reports110.stream(seed, reports)` using the report count logged by each fit. A report can supply two training examples. The audit checks that the last report reaches the logged number of examples (`batch × steps`) and includes its full text even if the trainer needed only its first claim. Each stream digest covers the original token sequence, with a single space between tokens and a line feed after each report, encoded as UTF-8.

## Comparison

The panel slots are filled with words from the generator vocabulary before tokenization. The writer's word tokenizer splits punctuation, including apostrophes. Both sources undergo the same case folding and removal of punctuation tokens. All person names map to one person marker, including objects of relations. All scalar values map to one value marker. Both indefinite articles map to `a`. Word order is retained.

A whole report matches only if its complete normalized sequence equals a complete training report. The per-seed and union counts refer to panel variants, regardless of repeat training occurrences. A set enters `clean_ids` only when all five variants are absent from all three streams.

A fact fragment matches when its normalized words occur consecutively within any one training report. Each set contributes two fragments. Repeated fragments count once per position in the panel and once overall in the distinct-template total. The two fragments may have different training witnesses. Fragment matches never disqualify a set from `clean_ids`.

This check measures exact normalized reuse. It does not rule out familiar phrasing, shared vocabulary or close paraphrases.
