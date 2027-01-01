# Does the learned order hold at 48 reads?

**The five-read training recipe matched the earlier traversal on the archived long-path tests.** The three-read control also passed all the ordered and passive-pair tasks, then lost accuracy when the same chain mixed active and passive clauses.

## Where the shorter training stopped working

| Complete paths in all four states | Cases | 1.3 rules | 1.4 trained through 3 | 1.4 trained through 5 |
|---|---:|---:|---:|---:|
| Active nesting | 1,000 | 1,000 | 1,000 | 1,000 |
| Ordered paraphrases | 1,000 | 1,000 | 1,000 | 1,000 |
| Passive pairs needing a reorder | 452 | 452 | 452 | 452 |
| Fully passive nesting | 500 | 500 | 500 | 500 |
| Mixed active and passive in one phrase | 500 | 491 | 219 | 491 |
| Mixed instructions in sequence | 500 | 494 | 249 | 494 |
| One mixed phrase beyond both simple orders | 374 | 366 | 98 | 366 |
| Mixed instructions beyond both simple orders | 363 | 357 | 117 | 357 |

The last two rows are subsets where neither printed order nor a global reversal can work, even with correct intermediate verbs. The comparisons use countsTiny-11 and countsNoise-11. Each uses 9,000 generated prompts with the same probability of omitting noun markers, the same frozen word model and the same support gate. Longer training prompts supply more distinct pair comparisons. This experiment does not separate the effect of their number from their diversity.

## What changes with depth?

Each entry is the number of worlds passed out of 100. The two forms use the same graphs.

| Reads | One mixed phrase, trained through 3 | Trained through 5 | Mixed instructions, trained through 3 | Trained through 5 |
|---:|---:|---:|---:|---:|
| 3 | 100 | 100 | 100 | 100 |
| 6 | 68 | 93 | 85 | 98 |
| 12 | 28 | 98 | 51 | 96 |
| 24 | 16 | 100 | 13 | 100 |
| 48 | 7 | 100 | 0 | 100 |

The five-read results are not monotonic. They describe these particular templates and random samples. They cannot establish that increasing depth makes a question easier. The earlier comparator trained on five reads with raw interval counts, wide-11, passed 290/500 single mixed phrases and 454/500 mixed instructions. Bounding the counts and supplying comparisons between them helped on these tests. The pre-revision counts-11 reader already recovered 491 and 494 respectively.

## Scoring

The [audit](eval/audit.py) reproduces the [archived 1.3 results](fixtures/v13/audit.json) from question generators and full memory replays. The original and reworded paths use 64 and 128 registered names. The extra mixed cases use 128. The research interface raises the limit to 64 reads and 1,024 tokens. Slots reuse lexical representations modulo twelve, while the actual addresses remain distinct.

For each graph, an initial chain ends in a city. Then that city changes, a middle link redirects the question to a different suffix, and one link is removed. A pass requires every person, field, value and stopping point to match in all four states. The [widened cellular store](eval/lengths.py) is single-source with the seven-tick propagation rule. All 54 small-grid channel comparisons matched the original implementation. The exact reference plans were also checked in each state.

These constructions were available during development. They test structure and depth under controlled wording. The two independent panels in the [main report](README.md) test less familiar phrasing at depths one through six.

[Full counts](results/audit.json) · [Selected examples and traces](results/audit-examples.json.gz) · [Initial run](round1/results/audit.json)
