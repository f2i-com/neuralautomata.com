# When a reliable source stops being right

[Try Recall](https://neuralautomata.com/experiments/recall/) · [SoftN player](https://neuralautomata.com/softn/#recall) · [Summary](change.csv) · [Decision log](change-trials.csv) · [Replay](change-probe.mjs)

A reporter has been right repeatedly. A user now says the other reporter is right. Is this an isolated mistake, or a change that will last? The [earlier study](trust.md) found stale suggestions after a sudden reversal. Here we separate two ways to respond, checking more often and restarting the scores when enough contradictory evidence arrives.

## Findings

**Early resumed correct suggestions after three user replies in all 36 switch windows.** It asked 137 more questions than Legacy across 1,422 disagreements and made 35 fewer wrong suggestions. The extra questions matter. Simply checking more often, without the detector, produced the fewest errors overall.

| Policy | Questions | Suggestions | Wrong suggestions | Error rate among suggestions |
| --- | ---: | ---: | ---: | ---: |
| Legacy | 774 | 648 | 74 | 11.42% |
| Frequent | 956 | 466 | 35 | 7.51% |
| Balanced | 719 | 703 | 76 | 10.81% |
| Early | 911 | 511 | 39 | 7.63% |

Changing the detector while keeping the same check interval gives a clearer comparison.

* **Early and Frequent** both require a check after one suggestion. Early saved 45 questions and made four more mistakes. Three came during repeated changes and one during gradual drift.
* **Balanced and Legacy** both allow two suggestions. Balanced saved 55 questions. It made two extra mistakes during drift and recovered in nine additional switch windows.
* **Noisy sources** exposed the cost of frequent checks. On 237 noisy disagreements, Frequent and Early each asked 168 times and got 13 of 69 suggestions wrong. Legacy and Balanced each asked 127 times and got 24 of 110 wrong. The usually reliable reporter was wrong 43 times in this draw. Neither detector triggered an alarm here.

### How quickly did a correct suggestion return?

| Policy | Recovered switches | Mean first correct step | Mean replies before success |
| --- | ---: | ---: | ---: |
| Legacy | 27 / 36 | 6.00 | 4.56 |
| Frequent | 36 / 36 | 6.17 | 4.83 |
| Balanced | 36 / 36 | 4.83 | 3.00 |
| Early | 36 / 36 | 4.42 | 3.00 |

All nine missed recoveries for Legacy occurred during repeated switches. Its averages exclude those windows. With Early, 21 windows had a correct suggestion at step four and 15 at step five. Each followed three requested checks. This is the delay until the first correct suggestion, including any earlier wrong suggestions.

Both detectors signalled once in each of the 36 hard switch windows. Both recorded **zero false alarms** on these streams, including the 12 isolated lapses. Each also signalled once per gradual drift session, 12 times in total. A short trial with no false alarms cannot rule out false alarms on longer or noisier streams.

## Four ways to decide

| Policy | Ask for a check after | Restart on a detected change |
| --- | --- | --- |
| Legacy | Two unverified suggestions | No |
| Frequent | One unverified suggestion | No |
| Balanced | Two unverified suggestions | Yes |
| Early | One unverified suggestion | Yes |

Legacy uses Recall 4.2’s original rule. Frequent changes only how often a human check is required. The two newer policies watch user feedback about the same pair of reporters on the same topic. The detector looks for three consecutive verified reversals against an established leader. A single mistake can prompt caution. Only a confirmed change counts as an alarm in this study. The source scores change online. The neural network weights stay fixed.

## Paired test

Each policy plays the **same 72 generated sessions**. Each session has two named reporters and a single topic, drawn from city, job, preference and pet name. Every disagreement concerns a fresh person. After eight people, the player starts a new group, clearing the facts while keeping the source history. A new session clears both.

Each condition has 12 sessions. Three sessions each begin with 4, 5, 6 or 8 disagreements. These lengths put the switch at different points in the schedule of human checks. Every session then has 14 further disagreements. That gives 237 decisions per condition per policy, 1,422 per policy and 5,688 in all. Four policies replaying one stream do not create four independent samples.

| Condition | Which reporter is right? |
| --- | --- |
| Steady | The same one throughout. |
| Noisy | One reporter has an 85% chance per decision throughout, including the initial period. |
| Lapse | The usual leader is wrong only on the first decision after the initial period. |
| Abrupt | The other reporter takes over for all 14 later decisions. |
| Drift | The other reporter’s chance rises from zero initially to 1/14 on the first later decision, then 2/14 and so on to certainty. |
| Repeated | The other reporter takes over for seven decisions, then the original leader returns for seven. |

The script generates the entire schedule before the first prediction. Reporter identities, speaking order and the two values vary using fixed seeds. The actual dialogue handler receives only two statements. It gets the winning reporter’s name only if it asks for help. Tentative answers are scored privately. No right or wrong signal, switch time, reliability label or answer key is passed on those turns. The policies may therefore see different subsets of feedback even on the same inputs.

## What counts as recovery?

Only the abrupt and repeated conditions have a sharp change to a new, consistently correct reporter. Each policy sees 36 such switches, with 14 steps to recover in the abrupt condition and seven per switch in the repeated condition. A switch window ends at the next switch or the end of the session.

* Recovery means the first tentative answer matching the new leader. An answer supplied by the user cannot count. The first decision after a switch is step one.
* A detection means the first confirmed alarm in that window. The detector can signal before, after or without a correct suggestion. Policies without a detector can still recover.
* A false alarm is a confirmed alarm outside a switch window, including on a lapse or noisy but stationary stream. A second alarm in a single switch window also counts as false. We report alarms during gradual drift separately because there is no single correct time to signal.
* Mean time and checks to recovery include only windows with a correct suggestion. Report the number recovered alongside these averages. A rule that stays silent through difficult windows can look faster on those it does answer.

## Reading and reproducing the results

In [change.csv](change.csv) each policy has an overall row and one row per condition. `asked` counts interruptions. `offered` counts tentative answers and `wrong / offered` is the error rate among them. The `post_` fields cover the last 14 decisions of each session. Divide `wait_steps` and `checks` by `recovered` for mean first-success step and prior user replies among recovered windows. `alarms` counts confirmed signals, split across `detected`, `false_alarms` and `drift_alarms`.

[change-trials.csv](change-trials.csv) contains one row per decision. Match policies using `seed` and `step`. A zero `segment` or `window_step` marks a decision outside a hard switch window. `recovered` marks only the first successful suggestion in a window and `checks` records the preceding checks on that row. The script independently recounts recoveries, delays and checks using the chosen reporter and known phase boundaries.

From the checkout or extracted kit, run with Node 24.

```sh
node experiments/conversation/change-probe.mjs
```

The default run compares both recorded tables after normalising line endings. Append `--write` to regenerate them. Runtime is printed separately.

## Limits

This is a small synthetic stress test with one clear fact per person, two sources, known grammar and truthful user replies. Even a correct suggestion could have been a lucky choice. The tests cannot establish that a particular person is reliable, that these thresholds are optimal, or how often changes happen in real conversations. The relative value of an extra question and an incorrect answer depends on the application.
