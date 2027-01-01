# Learning mixed clauses and when to decline

## What changed

The 1.4 reader predicts roles and uses a small network to compare operations in pairs. It can only order the operations its language classifier identifies. For example, in *the person helped by the one they trust*, the noun *one* signals that an inner relationship follows. Losing that signal can swap the first two reads.

The [1.5 reader](reader15.py) reuses the original small decoder and adapter, registry, 1.4 pairwise comparator, vote aggregation, validation and cellular update rule. Two sets of weights change.

* The [word classifier](roles15.py) starts from the 1.3 weights used in 1.4. It sees two 96-dimensional frozen decoder states, 256 hashed spelling features and three position indicators. Its original 96-unit word projection and two-neighbour context on each side remain. A second linear map adds offsets −3, +3, −4 and +4 to that preactivation. Zero initialisation makes the starting function identical to the old one. Max pooling, a residual connection and 17 output classes give skip, open, three active links, three prefix links and nine terminal roles. The extended classifier has 137,297 parameters. The local control has 100,433.
* The [support classifier](gate15.py) retains the 28,609-parameter architecture and starts from mixed-11. It reads word features with a three-token local window and maximum pooling. The score is the sigmoid of a learned logit. Values below 0.5 block the candidate before any evidence lookup. Scores have no calibration guarantee.

The comparator still has 481 parameters. It predicts a preference for each pair of operations using endpoint roles and interval features. It receives no word identities or evidence. A deterministic sort uses win counts, then summed probabilities and textual order for ties. Every operation participates, including the terminal read. A misplaced terminal, multiple start occurrences, excess length or a missing goal can invalidate a candidate independently of the support classifier.

## Training

The [clause generator](clauses.py) draws paths of up to five reads. It marks noun, active, prefix and terminal roles before removing the annotation characters from the text. It varies the nesting depth, active and passive voices, sequential clauses and references to the previous person. About 40% of samples come from the older short grammar. Generated English can sound repetitive or awkward, and the reused stream retains the annotation limitations of the 1.3 study.

Both context widths train on the same examples for a given seed. The objective combines token cross entropy with 0.035 times a ranking loss over all terminal positions and a null choice. The selected stream contains 4,882 requests without a supported goal and 71,918 supported examples. The head learns to select a role for each word. The frozen comparator then uses those roles.

The [support generator](contrast.py) samples groups of four. Matched groups share a starting person, referring expression and preceding context. Two requests ask for a supported field. Two ask about the same unsupported property, relation, time, comparison or explanation. The two pairs need not share the final field. The alternative stream reuses 1.4 training material, including older public samples. The training code never loads 1.4 or 1.5 evaluation panels. The 1.4 failures did inform our choice of training constructions. The date generator excludes 2012 from its year draws.

The selected run contains 12,362 matched groups, plus 27,352 individual legacy examples. Overlap between the positive template lists yielded identical positive text in 257 matched groups. Negative twins were distinct. The comparative loss operates on matched groups only. It penalises squared disagreement within each pair of sigmoid scores with weight 0.35. It also adds 0.12 times the softplus of two minus the smaller positive logit plus the larger negative logit. The control uses binary cross entropy alone on exactly the same examples.

For each seed, both head families train for 800 batches of 96 with AdamW, 0.01 weight decay and a gradient norm limit of 1. The word classifier uses a cosine learning rate schedule from 0.001 to 0.00008. The support network uses 0.0016 to 0.0001. There are twelve fits across seeds 11, 23 and 47. [The protocol](protocol.json) fixes the deployed combination at context-11 and pair-11.

## What explains the change?

| Intervention on fresh prompts | Complete positives /120 | Reordered /64 | No lookup /96 | Both phrasings with no lookup /48 |
|---|---:|---:|---:|---:|
| 1.4 | 95 | 46 | 76 | 32 |
| New roles with old support check | 111 | 61 | 77 | 33 |
| Old roles with new support check | 96 | 46 | 85 | 39 |
| Retrained local context and paired support | 111 | 61 | 85 | 39 |
| Extended context and ordinary support loss | 111 | 61 | 85 | 39 |
| Extended context and paired support, seed 11 | 112 | 61 | 86 | 40 |
| Seed 23 | 111 | 61 | 85 | 39 |
| Seed 47 | 112 | 61 | 85 | 39 |

Updating word roles explains most of the recall gain. The new gate accounts for most of the extra declines. In this test both context widths solved 61 of 64 reorderings. Ordinary cross entropy solved nearly as many cases as the extra paired loss. The evidence for a specific benefit from the wider window or the extra loss is weak. Both controls already trained on the richer data.

The [marker intervention](eval/diagnose.py) compares candidates before support filtering. It swaps predictions only where both taggers assign either *open* or *skip*, leaving every link and target in place. On the 64 reordering cases, the old reader solved 46. Replacing its noun markers with the new ones raised this to 53. The new reader solved 61, falling to 50 when given the old markers. The effects depend on the other word decisions. This intervention helps locate an error and does not identify a unique causal contribution for every parameter.

## Evaluation design

The independently authored [challenge](challenge/README.md) covers one to six reads, 20 prompts per depth. Each of the six terminal fields occurs 20 times. A reorder requires that reading the intermediate verbs in textual order gives a different sequence of fields. The goal is excluded. A separate AI agent wrote the data from a task specification without access to implementation, earlier questions or model outputs. These are constructed English examples with a single author's labels. Prior releases and demonstrations are development data.

The [scorer](eval/score.py) assigns each question a random registry and two paths with different end values. Only the starting slot is shared among their intermediate people. It shuffles the initial reports, executes the predicted plan, then changes the first report to select the other path. A positive needs both full traces, including addresses, values, fields and sources. An independent exact store checks the same lookups. A canonical rewording shares each original world. The statements enter as typed reports. The separate conversation evaluation covers sentence interpretation.

The unsupported panel has 48 meaning pairs with the same registry within a pair. There are six pairs in each of eight categories. The **direct** metric counts vetoes by the support network. The **system** metric includes other invalid plans. An attempted read returning Unknown still counts as an acceptance. On the 48 pairs the direct classifier declined both, only one, or neither in 36, 9 and 3 cases respectively. Those counts were 29, 13 and 6 in 1.4. On supported requests it vetoed one correct plan, compared with two for 1.4. No candidate could be built on three other positives.

A paired resampling of 10,000 draws over the 120 positive prompts gives a descriptive 95% interval of 6.7 to 21.7 percentage points around the 14.2-point improvement. Constructed prompts share language and grammar. This measures variation under resampling these prompts, without a claim about unrestricted English.

[The overlap audit](eval/overlap.py) case-folds words, drops punctuation and substitutes one placeholder for the named start. It checks the selected role, support and ordering supervision streams, including predecessors, and earlier wording panels. It cannot rule out shared fragments or matches in base-model pretraining. The [length audit](eval/audit.py) reproduces historical counts with larger registries and four memory states per world. The [date study](DATES.md) is a targeted diagnostic, separate from the independent panel.

Memory uses a typed plane per active source, person and field. A write propagates over seven ticks in a 4 × 4 grid. A read takes its value from the southeast latch. Every returned person selects the next address. Unknown or conflicting evidence stops traversal. Terminal inverse queries scan registered people. This study holds all these mechanisms fixed.
