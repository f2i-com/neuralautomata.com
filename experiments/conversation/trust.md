# When can Recall make a tentative suggestion?

[Try Recall](https://neuralautomata.com/experiments/recall/) · [SoftN player](https://neuralautomata.com/softn/#recall) · [Summary](trust.csv) · [Individual decisions](trust-trials.csv) · [Replay code](trust-probe.mjs)

Two people disagree about where a friend lives. One has been right several times before. Should the assistant suggest an answer, or ask again? We count how often a suggestion saves a question and how often it gives the wrong answer. A suggestion still leaves both reports open to correction.

## Findings

Out of 3,072 disagreements, Recall asked for clarification 2,033 times. It volunteered **1,039 tentative answers** (33.82% coverage). Of these, **175 were wrong** (16.84%). All 2,033 requested corrections were read back correctly. After saving and reloading midway, the next decision matched uninterrupted play in all 96 sessions.

| Condition | Asked | Offered | Correct offers | Errors per offer |
| --- | ---: | ---: | ---: | ---: |
| Stable | 256 | 256 | 256 | 0% |
| Noisy | 332 | 180 | 146 | 18.89% |
| Coin flip | 424 | 88 | 43 | 51.14% |
| Reversal | 384 | 128 | 64 | 50% |
| Topic | 256 | 256 | 256 | 0% |
| Both wrong | 381 | 131 | 99 | 24.43% |

**The clearest failure came when the reliable reporter switched.** Recall got all 64 suggestions right before the switch and all 64 wrong afterwards. By design, each topic had one suggestion before the change. Recall offered the old favourite once more per topic before asking again. It then asked on the remaining cases. The test ends after four further disagreements per topic, so it cannot say how long recovery would take.

With stable or topic-specific expertise, requests for clarification fell from 192 in the first half to 64 in the second half in each condition. With unpredictable reporters, chance streaks still prompted 88 suggestions, 45 of them wrong. A strong recent record alone can mislead.

| Strategy | User replies requested | Answers offered without help | Wrong offers |
| --- | ---: | ---: | ---: |
| Always ask | 3,072 | 0 | 0 |
| Recall with feedback | 2,033 | 1,039 | 175 |
| Always pick the latest report | 0 | 3,072 | 1,565 |
| Always pick a fixed reporter | 0 | 3,072 | 1,598 |

The last two rules answered every case. They got 1,507 and 1,474 right respectively. Recall could choose easier cases and request help on the rest. Comparing their accuracy without accounting for coverage would favour Recall.

## How the test works

The [decision rule](trust.mjs) keeps a separate score for each reporter on each topic. The scores change during play while the neural network’s weights stay fixed. A user reply supplies one check for each reporter. Older checks retain 65% of their previous weight per update. A score starts at one half and equals (1 + weighted hits) / (2 + weighted checks). Each reporter needs three checks on that topic before Recall will suggest an answer. The leading score must meet a threshold and exceed the other by at least 0.30. The threshold starts at 0.68 and rises when earlier leaders fail checks. Two unverified suggestions trigger a fresh check for that pair on that topic. These scores are heuristics, with no calibration as probabilities.

The script creates 96 independent sessions. Each session covers all 32 combinations of eight people with four topics, split into two halves of 16. Each half has four examples per topic. The script shuffles subjects, speakers, topic order, the order of the two reports and the values they claim. Each of the six conditions gets 16 fresh sessions. The first and second halves test different facts.

| Condition | Who is right? |
| --- | --- |
| Stable | One reporter is always right. |
| Noisy | One reporter has an independent 85% chance of being right on each decision. |
| Coin flip | Each reporter has a 50% chance on each decision. |
| Reversal | The reliable reporter switches after decision 16, without warning. |
| Topic | Each reporter is right about two of the four topics and wrong about the others. |
| Both wrong | On four randomly selected decisions in each half, a third value is correct. One reporter is right on all the remaining decisions. |

All names, statements and target answers are generated before any predictions. The evaluator sends a pair of reports in one message through the same dialogue handler as the player. On a question, it replies with a reporter’s name, for example “Vera is right”, or supplies a new fact starting with “Actually” if both are wrong. It then asks a direct question to check the confirmed answer. When Recall volunteers an answer, the evaluator scores it privately and immediately moves on. **No feedback is given on any volunteered answer**, even a wrong one. Only the simulated human knows the answer key.

The script saves the first half through JSON, reloads it in a separate session and continues with that copy. As a check, it also sends decision 17 to the uninterrupted session and compares the action, decoded answer and both source/value pairs. The check contributes no extra scored decisions. The two branches are compared at that point only.

## Comparisons and limits

Always asking costs one user reply per decision and makes no unassisted predictions. Its error rate among suggestions is undefined. Always accepting the last report and always picking a single named source each cost zero replies. Both get the original claims directly, with perfect parsing. The fixed source is chosen before the session, regardless of speaking order. For balance it receives the initially reliable role in half the sessions per condition. The coin flip has no reliable role.

These are scripted stress tests with a fixed Recall 4 network and a separate policy for when to ask. Within a session, later decisions depend on earlier feedback. The pooled numbers weight the six conditions equally. They do not estimate the reliability of real people, imply factual verification or measure open-ended language understanding. The artificial user always responds truthfully when asked. The design does not price the cost of believing a wrong answer. That cost may outweigh any saving in interruptions.

## Reading the files

The first row of [trust.csv](trust.csv) pools all decisions. Each condition then has a combined row and two rows for steps 1–16 and 17–32. The two halves share the same sessions. In [trust-trials.csv](trust-trials.csv), one row records a single disagreement, with the source labels and values in speaking order. An empty `winner` means both were wrong. An empty `after` means no feedback was given.

* `asked` counts requests for a reply. `offered / disputes` measures coverage, the share of cases in which Recall made a tentative suggestion.
* `correct` and `errors` count only volunteered suggestions. Divide `errors` by `offered` to get the error rate among suggestions. Leave it undefined if none were offered.
* `feedback_correct` counts correct reads immediately after a requested reply. These never enter suggestion accuracy.
* `arrival_correct` and `fixed_correct` count correct choices by the last-report and fixed-identity rules across **all** disagreements. `neither` counts cases in which both original reports were wrong.
* `reload_matches` counts matching decisions out of `reload_checks`. Only the second half contains these checks.

## Reproduce

From the site checkout or extracted kit, run with Node 24.

```sh
node experiments/conversation/trust-probe.mjs
```

This compares both CSVs after normalising line endings. Append `--write` only to replace the recorded measurements. Wall time is printed separately so that runs on different machines can reproduce the same data.

## Follow-up study — how long does a reversal take to detect?

The original reversal test stopped after four further disagreements per topic. This [separate replay](trust-recovery.mjs) follows each topic for 16 decisions after the reliable reporter changes. None of these decisions enter the 3,072-case results above.

**All 32 topic histories produced a correct tentative answer by the eighth disagreement after the change.** Half needed four replies from the user and half needed five. Across 512 decisions after the switch, Recall asked for help 248 times, volunteered 24 stale answers and made 240 correct suggestions. All 24 stale answers came in the first two decisions on a topic. Once a topic got a correct suggestion, every subsequent suggestion on that topic was also correct through step 16. Recall continued asking periodically.

| Earlier decisions per topic | Stale offers before first success | Questions before first success | First correct suggestion after switch |
| ---: | ---: | ---: | ---: |
| 4 | 1 | 4 | Step 6 |
| 5 | 0 | 4 | Step 5 |
| 6 | 2 | 5 | Step 8 |
| 8 | 0 | 5 | Step 6 |

Each row describes eight topic histories with the same sequence of actions. Timing matters because the policy asks again after two unverified suggestions. A switch just before a scheduled check gave the policy feedback immediately. A switch just after a check left time for two more mistakes.

For example, after six initial decisions, the old favourite got two more suggestions before Recall requested help. The next five decisions each cost a user reply. The first correct suggestion came at step eight. The full sequence for one topic was `--?????++?++?++?`, where `-` is a stale suggestion, `?` is a question and `+` is a correct suggestion.

### Method and limits

We ran 16 sessions, four per switch time. Each session had two reporters and two topics, city and preference. One reporter was always right until the switch and the other was always right thereafter. We alternated which reporter started out right and varied statement order, topic order and reported values using a seeded generator. Each round introduced a new person and one disagreement per topic. The script supplied the correct reporter’s name only when asked, including before the switch. It never rewarded or corrected a suggestion.

Every eight people, the script used `newGroup()` to clear facts while carrying the source history into the next group. It saved and reloaded the new group through JSON, checked that the source scores survived and verified that the old names, values and open disputes were gone. A group change did not tell Recall who was right.

Recovery here means the first correct suggestion after the switch. An answer supplied by the user does not count. The two topics in a session share reporters and the same switch time, and these are deterministic changes with perfect feedback. The results describe this schedule. They cannot establish a general recovery guarantee under gradual drift, unreliable user feedback or repeated changes.

[Download the recovery table](trust-recovery.csv). The first 16 rows pool all 32 topic histories. The remaining rows separate the four switch times. `step` counts decisions per topic from the switch. `asked`, `stale` and `correct` count actions at that step. `first_correct` counts new recoveries, and `recovered` is cumulative. Divide `checks_before_first` by `first_correct` where nonzero to get mean user replies for newly recovered topics. `stale_after_recovery` counts later wrong suggestions at that step.

Run with Node 24 to compare against the saved table. Append `--write` to replace only the follow-up CSV.

```sh
node experiments/conversation/trust-recovery.mjs
```
