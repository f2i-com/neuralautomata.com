# Language NCA 1.6 prompt overlap

None of the 264 frozen challenge prompts matched a training or archived prompt verbatim or after case folding. **Seventeen matched once names were masked.** They comprise eight of 120 panel requests and nine of 48 present-day requests. No numbered or historical request matched, even with decimal tokens masked. All challenge items were retained.

## Scope

From the experiment directory run `python -B -X utf8 -m eval.overlap`. The script checks input hashes against `freeze.json` and writes [results/overlap.json](results/overlap.json). It compares question text without running a model or scoring responses.

- For seeds 11, 23 and 47, the script replays the `wording16.role_stream` and `wording16.gate_stream` rows used by `train16.py`. Each stream has 700 batches of 96 rows. The masked and raw support heads share one prepared dataset per seed. The script counts it once, includes positive and negative examples, and checks role depths, support label counts and matched quartet counts against all nine fit records.
- Archived prompts include 1,188 rows from 13 panel and unsupported-question files through 1.5. The script also regenerates the input questions for the 1.0 archive (600 worlds with five variants each) and the 1.5 date probe (384 rows). The archive count includes repeated questions across variants. Some earlier panels also contribute to the training mixture.
- The scope excludes prior training of inherited weights outside those streams, generated stress tests and semantic similarity. Zero literal matches cannot establish that every construction was unseen.

## Comparisons

Every comparison requires equality of the entire transformed question. `exact` compares the original strings. `casefold` applies Unicode case folding. `slot_literal` also masks whole registered name tokens while retaining punctuation and spacing. `digit_literal` additionally masks each whole decimal token. The two word-only comparisons use the same alphanumeric word boundaries as the date probe. `slot` masks names and discards punctuation and whitespace. `digit` also masks decimal tokens. All six methods distinguish the 264 challenge prompts from one another.

| Source | Rows | Exact | Casefold | Slot literal | Digit literal | Slot | Digit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Training seed 11 | 134,400 | 0 | 0 | 11 | 11 | 13 | 13 |
| Training seed 23 | 134,400 | 0 | 0 | 12 | 12 | 15 | 15 |
| Training seed 47 | 134,400 | 0 | 0 | 11 | 11 | 14 | 14 |
| All training | 403,200 | 0 | 0 | 15 | 15 | 16 | 16 |
| Archived fixtures | 4,572 | 0 | 0 | 8 | 8 | 8 | 8 |
| Combined | 407,772 | 0 | 0 | 17 | 17 | 17 | 17 |

Each match count measures distinct challenge prompts with at least one hit in the indicated source. Seven of the 16 word-only training matches also occur in the archives. The training matches include seven panel questions and nine present-day questions, all at depths one or two. One additional archived match is a reordered panel question at depth three. None of the 56 reordered questions matched a training row.

The JSON report gives the number of matching source rows for each challenge ID under `sources`. Temporal IDs include a suffix for the triplet member. Summary arrays in `by_depth` run from depth one through six.
