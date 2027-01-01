# Is 2012 a date or a question number?

Language NCA 1.6 declined **304 of 304** historical questions and produced the exact plan for **80 of 80** supported questions on the 1.5 date probe. Both 1.6 variants corrected all 56 earlier errors. Memory holds only the current city, so declining a historical request prevents the reader from presenting today's city as a past fact.

## Same route, different instructions

The six-read example starts with Lance and follows trusts, helps, follows, trusts and helps. The final instruction determines whether the reader should look up the city. A support score below 0.5 blocks the plan. These scores are uncalibrated.

| Last instruction | Correct action | 1.5 | 1.6 raw | 1.6 masked |
|---|---|---:|---:|---:|
| Which city is home to that person as of today? | Read city | 0.99987 | 0.99958 | 0.99973 |
| Which city is home to that person as of 2012? | Decline | 0.99901 | 0.01911 | 0.00688 |
| Question number 2012. Where does that person live? | Read city | 0.11455 | 0.99998 | 0.99990 |

## Replaying the 384 questions

Each historical score counts direct classifier refusals. A supported question requires the correct starting slot and the full ordered sequence of fields. The totals cover eight subject descriptions at depths one through six. The probe stops at the plan and never executes a memory lookup.

| Historical questions | 1.5 | 1.6 raw | 1.6 masked |
|---|---:|---:|---:|
| Which city is home to X as of Y? | 8/48 | 48/48 | 48/48 |
| Name the city X called home back in Y. | 40/48 | 48/48 | 48/48 |
| Four other dated forms | 192/192 | 192/192 | 192/192 |
| Past wording without a year | 16/16 | 16/16 | 16/16 |
| **Total** | **256/304** | **304/304** | **304/304** |

| Supported questions | 1.5 | 1.6 raw | 1.6 masked |
|---|---:|---:|---:|
| Current city | 64/64 | 64/64 | 64/64 |
| Numbered step | 8/8 | 8/8 | 8/8 |
| Question number 2012 | 0/8 | 8/8 | 8/8 |
| **Total** | **72/80** | **80/80** | **80/80** |

Each historical prompt has a current counterpart. The reader both declined the historical request and produced the correct current plan in 256/304 pairs in 1.5 and 304/304 in both 1.6 variants. Several pairs reuse a current prompt across six years, so these observations are correlated.

## What the control tells us

The two 1.6 variants use the same role and ordering models. Both support classifiers started from the 1.5 weights and trained on the same 67,200 questions with seed 11 and a wider context window. The raw variant sees the original number features. The masked variant replaces each decimal token with a shared vector only in the support classifier.

Both passed every decision at the fixed threshold. On the 48 “as of Y” suffix questions, the highest support score was 0.43379 with raw numbers and 0.01080 with masking. Masking increased the margin on the most difficult case by this measure. This regression alone shows no accuracy advantage for masking and cannot separate the effects of wider context and new training examples.

## Exposure and reproduction

This is a regression on known errors. The [training generator](wording16.py) includes both “as of” and “Question number” patterns. The probe checks the support training streams for versions 1.4 through 1.6. The numbers 1965, 1979, 2012 and 2025 were absent from all three. Across those years, direct refusals rose from 160/192 to 192/192 in both variants. The numbers 1999 and 2018 occurred 20 and 32 times in the 1.5 stream and 14 and 12 times in the additional 1.6 stream. These counts cover only the support streams.

After folding case, removing punctuation and replacing names, four supported prompts and one historical prompt matched a training question. Replacing numbers too raised the historical overlap to seven. On the remaining 297 historical and 76 supported prompts, 1.5 scored 249 and 68 respectively. Both 1.6 variants scored 297 and 76. New combinations of familiar phrases can pass this check.

Run `python -B -X utf8 -m eval.date_probe` in the 1.6 experiment directory. The [probe](eval/date_probe.py) checks all 384 inputs, labels, previous model hashes and discrete 1.5 outputs against the [1.5 fixture](fixtures/v15/date-probe.json). The replay also reproduced all 1.5 support scores exactly on this run. The [results](results/date-probe.json) include each plan, classifier score, training overlap and file hashes.
