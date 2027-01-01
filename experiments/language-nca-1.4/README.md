# Language NCA 1.4

**Can a model choose the order of memory reads and recognise questions its memory cannot answer?**

A 481-parameter network now compares pairs of operations and votes on which should come first. It replaces the phrase traversal used in 1.3. On the second independent test it matched the traversal on **31 of 35** questions that required reordering. Reading the intermediate verbs in printed order solved none. The full system declined **47 of 48** unsupported requests, up from 24 for 1.3.

[Open the offline lab](viewer/Language%20NCA%201.4.html) · [Try a conversation](REPRODUCE.md) · [How the model works](METHOD.md) · [Long paths](LENGTHS.md) · [Published 1.3](https://neuralautomata.com/experiments/language-nca-one-three/)

![The 1.4 lab follows the learned order to Perth and the printed order to Sydney](viewer/preview.png)

## A question worth trying

Choose **Nested** and **Order**. The words *helped by the person trusted by Lance* mention help first. The reader gives the trust operation an earlier position. That sends it to Alice, then Orla. In the six-read example this route reaches Perth. Starting with help takes an equally well-supported route to Sydney.

Keep the evidence fixed and choose **Past city**, then **Try a date**. The lab exposes a real failure of the deployed model.

| Last clause | Support score at six reads | Outcome |
|---|---:|---|
| What city was home to that person in 2012? | 0.240 | Declines |
| Which city was home to that person in 2012? | 0.690 | Accepts and returns the current city |

The store has no history. Both questions should be declined. **Remove link** and **Add conflict** illustrate two different outcomes for a supported question. Those require consulting memory. The support score is an uncalibrated model output.

## Two independent tests

The first test revealed a regression on a separate, familiar benchmark. We revised training and obtained a second test from a different author. Both were written by AI agents working from the field definitions without seeing the models or training prompts. Each positive must produce every correct lookup, value and source before and after one report changes. Each unsupported request should produce no plan.

| Second test, after the revision | 1.3 | 1.4 |
|---|---:|---:|
| Complete paired paths | 66/72 | **66/72** |
| Subset requiring intermediate reordering | 31/35 | **31/35** |
| Correct declines | 24/48 | **47/48** |
| Valid questions with a wrong but executable plan | 5/72 | 3/72 |
| Valid questions with no plan | 1/72 | 3/72 |

The classifier itself vetoed 43 of 48 unsupported requests. Four more had no valid plan. The one false acceptance asked for a roommate, a relationship the store does not represent. The support classifier let all 72 positive questions through. In the six misses, four had the right operations in the wrong order and two had a goal error. [Positive traces](results/replica.json) · [Unsupported cases](results/negatives.json) · [Error analysis](results/diagnosis.json)

Ten positive and six negative questions matched wording in training or the earlier panel after normalising names, punctuation and case. **On the unmatched subset, both readers solved 56/62 positive questions. Correct declines increased from 21/42 to 41/42.** These checks cover the supervised streams available in this package. [Overlap report](results/overlap.json)

| First test | 1.3 | Initial 1.4 | Revised 1.4 replay |
|---|---:|---:|---:|
| Complete paired paths | 99/144 | 97/144 | 97/144 |
| Reordering subset | 38/76 | 38/76 | 38/76 |
| Correct declines | 38/96 | 78/96 | 78/96 |

The initial test has more difficult phrasing. Its two lost positive answers came from the classifier declining valid requests. One was “If I'm filling in the city of residence for Rina, what should I write?” The revised reader had already been developed by the time it replayed this test. Keep the panels separate. [Initial scores](round1/results/scores.json) · [Revised scores](results/scores.json) · [First panel](challenge/README.md) · [Second panel](replication/README.md)

## Did the network learn the order?

| How operations are ordered | Second test, reorder subset | First test, reorder subset | Archived passive pairs |
|---|---:|---:|---:|
| Printed order | 0/35 | 0/76 | 0/452 |
| Reverse printed order | 9/35 | 16/76 | 60/452 |
| 1.3 programmed traversal | 31/35 | 38/76 | 452/452 |
| 1.4 learned comparisons | **31/35** | **38/76** | **452/452** |

The learned reader matched 1.3 on these tests. There is no measured recall advantage over the earlier traversal. The improvement in recognising unsupported requests comes from a **separate 28,609-parameter classifier**. Giving the earlier traversal that same classifier produced identical aggregate scores on both new panels.

The base decoder and 1.3 role classifier are frozen. The comparator learns from relative positions in generated paths. It sees role and interval features, including counts of predicted noun markers. Generic code ranks the votes, validates the plan and executes it. Neither neural module sees the stored evidence. The 1.4 path has no fallback to the earlier traversal.

## A regression that changed the training recipe

Our first ordering model passed all 452 historical reordering examples and still failed 66 of 600 controlled questions. Its training annotations always included the noun markers, but the frozen classifier sometimes missed them. When that happened, the model could place a terminal field such as colour between two relationship reads.

The revision drops those markers on a random 12% of generated training prompts. It recovered **600/600 controlled paths in three training runs**, with the same support model recipe. The final reader also passed 2,700/2,700 middle-verb questions, 300/300 direction and edit scenarios and 360/360 scripted dialogue queries. The archived pilot with imperfect writes produced 583/600 paired answers for both readers.

The deployed comparator trained on questions of **two to five reads**. The shorter control, trained through three reads, could handle the 452 passive pairs but struggled with longer mixtures of active and passive clauses. [See the depth breakdown](LENGTHS.md).

The cellular store and an exact store agreed on the scored paths. This experiment measures planning and support decisions. It supplies no evidence that the cellular store is superior. The interface remains limited to registered names, a small fixed schema and single paths. Unknown attributes, negation, historical requests and ordinary conversation can still fool it.

## Inspect or reproduce

[Study design](METHOD.md) · [Lab guide](viewer/README.md) · [Training](train14.py) · [Inference](policy14.py) · [Reproduction](REPRODUCE.md) · [Verification](verify.py)

The study includes both runs, the initial checkpoints, the revised checkpoints, inputs, scores and downloadable browser traces. Python and JavaScript agreed on 19,776 plan comparisons across 4,944 questions in the final evaluation.
