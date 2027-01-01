# Language NCA 1.3

**“Find the person helped by the person trusted by Lance.”** The first verb is *helped*. The first memory lookup has to be *trusts*. In the [offline lab](viewer/Language%20NCA%201.3.html), that choice sends the six-read question to Perth. Starting with *helps* takes an equally well-supported path to Sydney.

On 144 independently written questions, **1.3 recovered both the original and edited paths 119 times, up from 48 for 1.2**. On the 63 questions that required intermediate operations to change order, the score improved from **0 to 55**. Training the new word classifier required at most three reads per question. A programmed traversal arranges the predicted word roles.

[Open the lab](viewer/Language%20NCA%201.3.html) · [Try a conversation](REPRODUCE.md) · [Read the method](METHOD.md) · [Inspect the scores](results/scores.json) · [Published 1.2](https://neuralautomata.com/experiments/language-nca-one-two/)

![A nested question leading to Perth or Sydney depending on the first two lookups](viewer/preview.png)

## What improved?

A pass requires every address, field, value and source to match twice. The second run changes a single report, which changes the answer. Each reader gets the same question and name registry. Both the cellular grid and an exact store follow its predicted plan.

| Independent questions | Cases | 1.2 | 1.3 in printed order | 1.3 in reverse | 1.3 inside out |
|---|---:|---:|---:|---:|---:|
| Intermediate verbs need reordering | 63 | 0 | 1 | 22 | **55** |
| Other wording | 81 | 48 | 64 | 42 | **64** |
| All questions | 144 | 48 | 65 | 64 | **119** |
| Same facts in standard wording | 144 | 144 | 144 | 63 | 144 |

The three 1.3 columns share the exact same predicted words, starting person and terminal field. Only the order of the intermediate links changes. Even a perfect memory can follow a mistaken plan. On these worlds the grid and exact store always agreed. This study provides no evidence that cellular propagation improves accuracy over an exact store.

| Number of reads | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---:|---:|---:|---:|---:|---:|
| 1.2, out of 24 | 18 | 18 | 4 | 5 | 2 | 1 |
| 1.3, out of 24 | 16 | 22 | 22 | 23 | 20 | 16 |
| 1.3 reordered, correct / eligible | — | — | 15/15 | 15/15 | 13/16 | 12/17 |

The [independent panel](challenge/README.md) was written by a separate AI agent who had the task specification and no access to the model, code or training examples. The checkpoint and scoring protocol were fixed before evaluating it. Eight questions matched training wording after normalising names, punctuation and case. Both readers solved all eight. **Among the 136 other wordings, 1.3 solved 111 and 1.2 solved 40.** Of 54 questions containing a word unseen by the new head during training, 1.3 solved 41 and 1.2 solved 16. See the [wording audit](results/overlap.json).

## Where it still fails

* **Unsupported questions.** Of 36 requests about history, negation, explanations and other unsupported topics, 1.3 declined 16. Version 1.2 declined 18. For example, “Give me the name of someone Otto doesn't follow” produced an ordinary forward follow lookup. A valid plan can answer a different question. [All unsupported requests](results/unsupported.json)
* **Missed and extra operations.** Of the 25 misses on the positive panel, 10 produced no plan and 15 produced a wrong plan. On Q144, “Gloria trusts someone who follows somebody else. Who does that second person trust?”, the model skipped *follows*. On Q215 it added a trust read to a question about Ben's favourite colour. [Word decisions and both traces](results/fresh.json)
* **Regressions.** Compared with 1.2, the new reader gained 76 questions and lost five. It also fell from 72/72 to 70/72 on an older set. For “Who is followed by the person the person the person Áine helps follows helps?” it swapped the last two reads by treating the last *helps* as the goal. [Older plans](results/prior.json)

## How far does it go?

| Earlier or development checks | 1.2 | 1.3 |
|---|---:|---:|
| First 1.2 wording panel, both traces | 49/144 | 93/144 |
| Second 1.2 wording panel, both traces | 54/144 | 109/144 |
| Controlled paths through six reads, all four states | 600/600 | 600/600 |
| Middle-verb counterfactuals | 2,700/2,700 | 2,700/2,700 |
| Archived 1.0 pilot, both edited-pair answers | 583/600 | 583/600 |
| Archived 1.2 nested pairs that require reordering | 0/452 | 452/452 |

The [length and ordering study](LENGTHS.md) tested a larger registry and paths up to 48 reads. The model passed all 2,000 ordered cases. In additional synthetic worlds it passed 491/500 mixed single phrases and 494/500 sequences of mixed instructions. The 15 failures preserved the verbs but changed their order. The longer tests use a narrow grammar. Unfamiliar English at six reads is still difficult.

The [dialogue check](results/dialogue.json) passed 300/300 controlled direction and edit scenarios and 360/360 scripted queries in 60 conversations. The interactive lab supplies typed evidence. The [command-line version](chat.py) also lets you give it sentences, inspect writes and ask follow-ups. Its pronoun and correction handling uses explicit rules.

## Study files

* [Method and comparisons across nine training runs](METHOD.md) · [Frozen protocol](protocol.json) · [Input hashes](freeze.json)
* [Training label audit](LABELS.md) · [Complete scores](results/scores.json) · [All independent questions](challenge/panel.json)
* [Reproduce the study](REPRODUCE.md) · [Lab guide](viewer/README.md) · [Automated verification](verify.py)
