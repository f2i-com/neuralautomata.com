# Language NCA 1.7 prompt overlap

None of the 256 challenge prompts matched a training or archived question verbatim or after case folding. **All 128 prompts containing an administrative identifier remained unmatched** even when names and numbers were masked and punctuation was ignored. This compares whole questions. Individual phrases and structures may still occur in training.

With the broadest comparison, 22 prompts matched training rows and 10 matched archived questions. Nine matched both sources, giving 23 distinct prompts in total. These were 16 current and seven historical questions without identifiers. Twenty had depth one and three had depth two. All 256 prompts remain in the panel.

## Match counts

Each cell counts challenge prompts with at least one matching source row. A prompt contributes at most once to any cell, even across repeated rows and seeds. All six comparisons distinguish the 256 challenge prompts from one another.

| Source | Rows | Exact | Casefold | Slot literal | Digit literal | Slot | Digit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Training seed 11 | 153,600 | 0 | 0 | 15 | 18 | 15 | 19 |
| Training seed 23 | 153,600 | 0 | 0 | 15 | 18 | 16 | 19 |
| Training seed 47 | 153,600 | 0 | 0 | 15 | 19 | 15 | 19 |
| All training | 460,800 | 0 | 0 | 15 | 20 | 16 | 22 |
| Archived fixtures | 4,836 | 0 | 0 | 9 | 10 | 9 | 10 |
| Combined | 465,636 | 0 | 0 | 15 | 21 | 16 | 23 |

The six comparisons follow the 1.6 audit. `exact` uses the original string. `casefold` applies Unicode case folding. `slot_literal` additionally replaces each whole registered name with a placeholder. `digit_literal` also replaces whole decimal tokens. Both literal comparisons preserve punctuation and spacing. The `slot` and `digit` comparisons use the corresponding masked sequences of alphanumeric words, discarding punctuation and whitespace.

## Reproduction and scope

Run `python -B -X utf8 -m eval.overlap17` from the experiment directory. The [audit script](eval/overlap17.py) writes [results/overlap17.json](results/overlap17.json) without loading a checkpoint or requiring a freeze manifest. It records input hashes, per-source match frequencies by question ID, and distinct matches by seed, prompt type and depth. Depth arrays run from one through four.

- For each seed the audit replays 76,800 role questions and 76,800 support questions from `wording17.py`. It includes positive and negative rows, including past-tense questions with and without a year. The selector learns from decimal-token windows in those same support rows, so they count once. The replay checks role depths, support labels, selector window counts and date labels against all nine training records.
- The archive contains 1,308 rows from 14 panel and unsupported-question files through 1.6, 144 questions from the 1.6 temporal triplets, 3,000 rows from the 1.0 archive including repeated world variants, and 384 date-probe questions. The audit verifies that 1.5 and 1.6 used identical date-probe questions and name registries, then counts that probe once.
- The audit covers the 1.7 training streams and the archived inputs listed here. It excludes earlier training of inherited weights, generated stress tests and semantic similarity. It measures wording overlap independently of model predictions.
