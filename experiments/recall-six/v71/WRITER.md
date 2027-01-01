# What did the writer learn?

The new writer is better at predicting the next token in prose and at using a clearly labelled project name. It still struggles to decide which of two conflicting names is current when the only evidence is ordinary conversation.

## Predicting text

The language test gives each model the same reference text up to each prediction. Perplexity measures how surprising the reference tokens are to the model. Lower values indicate better prediction on that particular collection. The score does not measure how engaging a generated conversation feels.

| Reference material | Examples | 7.0 | 7.1 | Relative change | 95% interval |
|---|---:|---:|---:|---:|---:|
| Everyday dialogue | 512 | 5.3574 | 5.4251 | +1.27% | +0.79 to +1.74% |
| Earlier dialogue | 384 | 4.8405 | 4.9244 | +1.73% | +1.06 to +2.39% |
| Separate chat evaluation | 102 | 20.3383 | 20.5903 | +1.24% | −0.43 to +2.90% |
| Cosmopedia | 512 | 16.8050 | 16.3526 | −2.69% | −3.14 to −2.22% |
| FineWeb | 512 | 26.5507 | 25.6933 | −3.23% | −3.72 to −2.76% |

We replayed 2,022 examples on the six packed versions from 6.6 to 7.1. The earlier losses agreed with the archive within 0.001 per example. One item in the separate chat file was outside the encoding limits and had been excluded in earlier rounds. Intervals resample paired examples 10,000 times. They represent differences across examples in this collection, with a single training seed. Some examples may be correlated. There is little evidence of a change in the 102-item set.

We repeated the comparison excluding exact answer matches, 13-token answer overlap and normalized dialogue prompts shared with training from 6.6 to 7.1. The direction held on every set. For example, the remaining 327 everyday examples scored 5.8849 and 5.9433. The remaining 505 FineWeb examples scored 26.6074 and 25.7353. This scan cannot account for every earlier pretraining source.

The 30.46M closing dialogue tokens brought everyday perplexity down from 5.5721 to 5.4251. FineWeb went from 25.5424 to 25.6933 over the same stage. The run changed both the amount and the mixture of text. A matched training control would be needed to isolate which change caused each effect.

## Does a correction beat a reminder?

Imagine you say the working title is **Walnut** and then replace it with **Sparrow**. We score two complete possible answers, “You called it Sparrow.” and “You called it Walnut.” Then we swap the order of the names and score again. A strict pair passes only if the latest name wins in both histories. A model that simply prefers one name cannot pass.

This exploratory test uses 16 pairs of names from the lessons and 16 pairs using other words. Those other words could still have occurred in prose. The four question wordings rotate across the pairs. The reader and display checker are absent. We change only what the writer sees. In two conditions, 13 intervening exchanges remove the original names from the writer's recent text. The two histories then yield identical inputs unless we supply a reminder.

| Writer input | 7.0 strict pairs / 32 | 7.1 strict pairs / 32 | 7.1 exact current sentence / 64 | 7.1 exact old sentence / 64 |
|---|---:|---:|---:|---:|
| Both names visible, no reminder | 0 | 0 | 1 | 15 |
| Visible with correct reminder | 3 | 32 | 49 | 0 |
| Visible with deliberately outdated reminder | 0 | 0 | 0 | 48 |
| Names outside the window, no reminder | 0 | 0 | 0 | 0 |
| Outside window with correct reminder | 32 | 32 | 48 | 0 |

A strict pass compares the summed log probabilities of the two token sequences including the end marker. The exact counts are stricter in a different way. Every token including the end marker must be the most likely choice given the preceding correct tokens. An alternative phrasing misses the exact count, even if it could be a good response. The two exact columns therefore need not add to 64. No experiment here demonstrates that the model freely generates an equally good answer for every name.

The older model already preferred the supplied name when both statements were gone, even though it never matched this exact response form. With both names present, 7.1 follows the reminder much more reliably. Giving it an outdated reminder can make it repeat the wrong name with equal ease. This is why the reader needs to check for later corrections before trusting a stored value.

### How this changed during training

The numbers below count exact sentences across 64 directions. The last column counts the **wrong** form when a stale reminder was supplied. High values there are undesirable.

| Tokens | Visible, no reminder | Visible, correct reminder | Out of view, correct reminder | Visible, stale reminder echoed |
|---:|---:|---:|---:|---:|
| 7.0 | 0 | 0 | 0 | 0 |
| 9.24M | 2 | 44 | 42 | 48 |
| 36.85M | 3 | 39 | 26 | 39 |
| 111.08M | 1 | 64 | 64 | 63 |
| 185.26M | 1 | 39 | 48 | 38 |
| 259.52M | 1 | 52 | 52 | 53 |
| 333.77M | 2 | 48 | 48 | 48 |
| 369.54M | 3 | 49 | 49 | 48 |
| 400M | 1 | 49 | 48 | 48 |

We designed this small diagnostic after training had started. It did not guide checkpoint selection. All nine model digests match the development trajectory. See `probe/case-*.json`, `language/summary.json` and `language/sensitivity.json` in the evidence archive, and [how to reproduce the run](REPRODUCE.md).
