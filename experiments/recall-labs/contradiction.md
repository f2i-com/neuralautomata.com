# Recall · Contradiction

[Zipp lab](https://neuralautomata.com/experiments/recall-contradiction/) · [SoftN project](https://neuralautomata.com/softn/#recall-contradiction) · [Measured results](contradiction.csv)

Zoe reports that Ivy likes mint tea. Try the conflicting report. Sam says apple pie. Both cells can decode their words with high confidence while the sources disagree. Now try Ivy’s own correction and replay the old report. The arrival-only memory switches back to mint tea. The two-slot memory keeps apple pie.

## What lives in the cells?

[The player](contradiction.mjs) keeps up to eight people and 64 value spellings in separate lists. The Recall 4 network (seed 71) writes a preference into a fresh tensor and selects its bank. Four quiet shifts copy the update down the bank. Each candidate retains only those five 48-channel float32 vectors and their validity flags, plus separate metadata for address, revision, source, reliability, status, kind and logical time. No candidate stores the preference text or value index. A question reassembles a temporary bank and decodes it with the network. Loss of two copies can be repaired on that scratch space. Erasing all five makes the claim unavailable.

The two sets of vectors and validity flags take up to 1,930 bytes per person, versus 965 bytes for the separate last-arrival control. At eight people the payloads total 15,440 and 7,720 bytes respectively. These amounts exclude the metadata, spelling lists, model, transient 320-cell tensor and JS objects. The control accepts every arrival, including delayed duplicates.

## Decision rules

A person’s direct correction supersedes claims at or before that logical time. A later report from a separate source can dispute the correction. Each source supplies at most one claim at a given time per person. We keep its latest time to block duplicates and late replays, even after a slot is gone. Each person can have 32 reporters and their own corrections. On a third claim we discard superseded claims first, then the oldest report. The current direct correction keeps its slot. An erased active claim blocks a decision until it is replaced or superseded. Erasure never promotes superseded evidence.

The [rule](contradiction-policy.mjs) shows the surviving answer or flags disagreement. A separate fitted policy can suggest a candidate or defer. Equally credible conflicting reports always defer, as do estimates less than five percentage points apart. The neural score measures the model's choice of a word. The fitted estimate predicts agreement with a fictional later resolution. Neither score establishes a real source’s credibility.

## How the comparison was made

The [fit script](contradiction-fit.mjs) decodes 128 independent neural candidates across eight name slots and 16 value slots. It reuses those decodes to generate histories. This isolates the decision policy from the cost of rerunning identical neural inputs. One quarter of histories on average contain a direct correction and a delayed replay. The others contain two independent reports about the same person. Source aliases change each episode. The history ends at tick 12. The older a report is, the closer its chance of matching the resolution moves toward one half. The direct correction defines the resolution in that condition.

The demonstration gives Kai a fictional past record of 19 correct reports out of 20, Zoe and Sam 15 each and Liv 10. Custom reporters start at 50%. These are fixed synthetic inputs. The logistic fit uses a bias, neural score margin, age capped at twelve ticks, independent agreement, past reliability, the competing source's reliability signed by agreement, and an indicator for direct correction. Resolution labels enter only as fitting targets and evaluation outcomes.

We fit on 4,096 histories (seed 8721). On 1,024 validation histories (9711), the lowest threshold giving at least 90% accuracy among answers was 74%. We froze the weights and threshold before scoring 1,024 new histories (410523). A matched reversal swaps the best and weakest future reporting rates while their historical records stay fixed.

| Scenario and policy | Answered | Correct | Accuracy among answers | Deferred |
| --- | ---: | ---: | ---: | ---: |
| Held out · last arrival | 1,024 | 538 | 52.54% | 0 |
| Held out · two-slot rule | 678 | 593 | 87.46% | 346 |
| Held out · fitted | 648 | 579 | 89.35% | 376 |
| Reversed · last arrival | 1,024 | 533 | 52.05% | 0 |
| Reversed · two-slot rule | 675 | 582 | 86.22% | 349 |
| Reversed · fitted | 617 | 497 | 80.55% | 407 |

The rule got more answers right overall than the fitted policy in both evaluations. On reversal, the fitted policy lost even its advantage in accuracy among answered questions. Both two-slot policies identified every conflict by construction. That tests the explicit event labels and the retained slots. It says little about recognising contradictions in unrestricted language.

### Calibration before withholding answers

The Brier score averages squared probability error for the top claim, including deferred cases. It increased from 0.1370 to 0.1956 on reversal. Rows below group top claims by estimated probability. The [CSV](contradiction.csv) includes counts, mean estimates, observed frequencies and Brier scores for each bin.

| Estimate | Observed on held-out histories | Observed on reversal |
| --- | ---: | ---: |
| 50–60% | 58.2% | 43.0% |
| 60–70% | 62.0% | 45.8% |
| 70–80% | 70.2% | 59.1% |
| 80–90% | 82.2% | 71.8% |
| 90–100% | 96.9% | 89.8% |

## Reproduce

From the repository or extracted project kit, use Node 24. Both commands are read-only. The first compares 43 transitions on portable JavaScript, Zipp WebAssembly and Zipp CPU JavaScript. The second verifies the checked-in CSV and fitted weights. To intentionally regenerate those two files, append `--write` to the second command.

```sh
node experiments/recall-labs/contradiction-test.mjs
node experiments/recall-labs/contradiction-fit.mjs
```
