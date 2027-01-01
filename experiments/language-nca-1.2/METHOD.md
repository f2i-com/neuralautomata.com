# How the question reader works

## Original weights and added supervision

The [1.1 base](https://github.com/f2i-com/neuralautomata.com/tree/a9ce5514deefe6e7b6bc50e0703fc267266a05bd/experiments/language-nca-1.1) is the original 1,000,608-parameter Language NCA pilot with its existing upper-block adaptation for word alignment. Its statement reader, tokenizer, word features and seven-tick cellular gates remain frozen. The browser includes the original weights and the aligned upper layers. See the [1.0 data record](https://github.com/f2i-com/neuralautomata.com/blob/45dced43df5020ede7e8a86e06e6dd25a00405b6/experiments/language-nca-1.0/DATA.md) for provenance. No larger language model was trained for this study.

The [features](lnca/roles.py) combine two 96-dimensional decoder outputs for each word, a 256-dimensional vector of hashed character sequences of lengths two through four, and three flags marking position relative to a registered name. The network maps these to 96 values per position. It combines the current, previous and following representations with a maximum across the question. After a residual addition, the [expanded head](flex.py) scores 13 choices. They comprise a blank, three forward links and nine possible goals including three reverse goals.

At each position the best goal competes against the best blank or link. The largest positive margin supplies the single goal, even if it appears first. All other predicted links stay in their original order. With no positive margin, an ambiguous starting name or a plan outside the permitted length the reader abstains. Scores are uncalibrated. One registered start is copied by the program. The executor also provides set lookup, the decision to stop on missing or conflicting evidence, and templated replies.

The [generator](phrases.py) marks one training word for each operation. Those marks are stripped before encoding. This supplies stronger supervision than the 1.1 whole-plan objective. The new network learns word roles and which goal to choose. The final reordering procedure is programmed. Multiple passive clauses can require more than one reassignment and remain a major weakness.

## Two experiments

**First round.** The [protocol](protocol.json) and [first hashes](freeze.json) pin 24 trained heads, two fixtures, the training code and model inputs. Eight recipes each used seeds 11, 23 and 47, 600 AdamW updates of 96 items, a peak learning rate of 0.003 and cosine decay. All three pooled contextual runs were perfect on 1,200 short development examples. We selected seed 11. A 144-question panel and 36 negative controls were then scored.

| First-round recipe | Correct pairs /144, seeds 11 · 23 · 47 |
|---|---|
| Whole question summary plus local context | 58 · 58 · 61 |
| Same recipe using spelling and position only | 64 · 63 · 61 |
| Same recipe without spelling | 37 · 36 · 35 |
| Same recipe with narrow templates | 25 · 23 · 23 |
| Local neighbours without pooling or goal ranking | 52 · 58 · 57 |
| Current word and position only | 51 · 50 · 49 |

The spelling control matched or exceeded the richer model on this set. The result does not establish a benefit from using the pretrained decoder features. [All 24 results](results/report.json)

**Second round.** After observing false positives, a regression and the supplied direction examples, we added negative, inverse and multi-clause templates. The revised training runs used 1,000 updates of 96 examples each, other optimiser settings unchanged. Seed 11 saw 25,853 one-read, 25,753 two-read and 25,397 three-read examples, plus 18,997 requests with no supported goal. Some unsupported prompts include an embedded relationship. No target requires more than three operations. The model has 81,613 trainable parameters. We chose the same stream ID for deployment, with 1,187/1,200 on the updated development set. Its [training record](expanded/fit-pooled_multi-11.json) contains the loss and checksum.

The [second freeze](seal.json) records the selected checkpoint and independent fixtures. The first panel had become development evidence. Only the [second panel](challenge/panel.json) remained unseen. The two panels have different authors and levels of difficulty. They are internally authored by AI assistants with the field vocabulary and task description. Neither is an independently sampled corpus of user conversations.

## What counts as recall?

The [scorer](eval/transfer.py) supplies the planner only the question and a registry with eleven decoys. It builds two routes with distinct outcomes. It shuffles the facts, queries the learned grid, then changes just the first link or the sole value for a one-read question. Every person, field, value and contributing source must match in both states. A reverse operation cannot equal a forward reference plan and scores a miss. Typed evidence isolates planning. The [historical check](eval/history.py) instead reuses all of the earlier pilot's actual predicted writes.

A diagnostic 1.1 baseline moves a field immediately preceding the starting name to just before STOP. It was designed after examining the original 72 items. The second panel gave it 19/144, up from 13/144 for unmodified 1.1. The reported interval for the expanded model resamples 144 paired differences with replacement 10,000 times using seed 14412. It does not include uncertainty over training runs or author style.

The original negative tests regarded inverse relationships as unsupported. In the second round an inverse final step is legal, so the comparable rejection counts exclude every item marked as reverse. The model does not generally support inverse intermediate steps, lists of queries, comparisons or facts about past states. In the first panel excluding reverse requests it rejected 22/24, versus 17/24 in 1.1. This improvement did not carry over to the second panel, where those counts were 8/30 and 11/30.

## Replication and interfaces

The browser and Python initially differed on 3 of 8,040 plan comparisons. The frontend hashed the uppercase letter in a slot such as P6 while training lowercased it. The final [browser runtime](viewer/browser.js) lowercases this feature. The [original export](viewer/revised.js) remains intact for inspection. Both implementations now agree on all 8,040 comparisons across the 4,020 prompts for the two deployed readers. No model weights changed. Unicode lowercasing and case folding can still differ on other inputs.

The [conversation wrapper](chat.py) explicitly handles name substitution, abbreviated corrections, carry-over of a prior question to another person and routing to the statement or question reader. It uses a single focus and no gender model. Each statement goes through the original learned writer. The dialogue tests are scripted demonstrations with random values. They do not validate reference resolution outside those conventions. The standard lab and chat cap plans at six fields. Only the separately documented long-path experiment increases those limits.
