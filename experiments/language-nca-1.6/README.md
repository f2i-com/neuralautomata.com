# Language NCA 1.6

**Can the reader tell “as of 2012” from “question number 2012”?** It declined all 48 historical requests in a new test. When the same digits identified a question about the present, it answered 29 of 48 correctly. Language NCA 1.5 answered 12.

[Open the standalone lab](viewer/Language%20NCA%201.6.html) · [Lab guide](viewer/README.md) · [Method](METHOD.md) · [Run the experiments](REPRODUCE.md) · [Results](results/scores.json)

![The six-read demonstration reaches Perth for question number 2012. The previous reader declines.](viewer/preview.png)

Choose **Year or ID**. Switch between **ID 2012**, **As of 2012** and **Current** without changing the reports. A six-read chain leads to Vera in Perth. Change the city to Hobart and check which questions follow the edit. The grid keeps current reports only. A historical request should stop before the first read. An accepted request with missing evidence returns *Unknown*.

## New questions

An independent author prepared [120 factual requests and 48 matched sets](challenge/README.md) without seeing the training data or outputs. The selected checkpoints, cutoff, input hashes and scoring code were [fixed](protocol.json) before scoring. For a supported question, credit requires the full path including sources on the original grid and again after a fact changes. A historical request earns credit only for a direct refusal by the support classifier.

| Test | 1.5 | 1.6 |
|---|---:|---:|
| Unfamiliar factual requests | 90/120 | **96/120** |
| Subset requiring reordering | 43/56 | 44/56 |
| Six reads in unfamiliar wording | 14/20 | 16/20 |
| Standard wording on the same 120 worlds | 120/120 | 120/120 |
| Current request | 43/48 | 44/48 |
| Current request with an identifier | 12/48 | **29/48** |
| Historical request declined | 46/48 | **48/48** |
| All three decisions correct together | 11/48 | **29/48** |

Seven factual requests improved and one regressed. The gain was 5 percentage points, with a paired bootstrap interval of 0.8 to 10 points on this panel. The examples come from a small, constructed set. Removing eight questions that matched training or archive wording after masking names and numbers and dropping punctuation gave 82/112 for 1.5 and 88/112 for 1.6. See the [overlap audit](OVERLAP.md) for its scope.

**An improved question** was “Whoever is helped by the person Klara follows has a favourite colour. What is it?” The previous reader inserted an extra trust lookup. The new one reads follows → helps → colour. On a six-read case it also recovered a missing help step from “gives someone a hand” (P116).

**A regression** was P070. The new reader interpreted “has the confidence of” as help and counted “follower” as an extra operation. It produced an executable but incorrect plan. Of 120 questions, 14 received a direct veto, four others lacked a valid plan and six ran a wrong plan. See the [full traces](results/fresh.json).

## Where the number matters

The support classifier receives a common vector for all decimal tokens and a wider window of surrounding words. A control trained on identical data retained the digits. The separate word reader sees the actual spelling in both models.

| Training seed | Correct sets with original digits | Correct sets with a common vector | Factual requests with a common vector |
|---|---:|---:|---:|
| 11, selected in advance | 24/48 | 29/48 | 96/120 |
| 23 | 26/48 | 30/48 | 94/120 |
| 47 | 26/48 | 30/48 | 94/120 |

On the [older date test](DATES.md), both seed 11 models declined 304/304 historical requests and produced 80/80 correct current plans. This includes 48/48 direct refusals for the suffix “as of Y”, up from 8/48. That test alone could not distinguish the two models.

In a [follow-up diagnostic](results/interventions.json), we substituted eight four-digit strings into each original numbered and historical prompt. In the control, at least one substitution changed the decision on 27 numbered requests and four historical ones. With the common vector, no support decision changed. The word reader still changed the final plan twice among the numbered requests (T039 and T044). In T039, changing 1998 to 2012 added a spurious help read.

Moving a fixed “Question number Y.” label from the start of the original current prompt to the end left all 48 selected plans unchanged, with 43 correct. The independently worded numbered questions were harder. The classifier blocked 14 of those, including 13 with correct candidate plans. Another four lacked a usable plan and one ran incorrectly. **Unfamiliar ways of labelling a request remain a major source of lost recall.**

## Earlier checks

| Test | 1.5 | 1.6 |
|---|---:|---:|
| 1.5 factual panel | 112/120 | 118/120 |
| 1.5 unsupported, no executable plan released | 86/96 | 86/96 |
| 1.5 unsupported, direct classifier vetoes | 81/96 | 82/96 |
| First 1.2 panel | 100/144 | 99/144 |
| Second 1.2 panel | 102/144 | 110/144 |
| Controlled edited pairs | 600/600 | 600/600 |
| Middle-verb trials | 2,700/2,700 | 2,700/2,700 |
| Deep mixed clauses at 3, 6, 12, 24 and 48 reads | 500/500 | 500/500 |

The [length audit](results/audit.json) uses an expanded registry and controlled English. The interactive lab supports up to six reads. Both readers also solved 583 of 600 edited pairs on the original archived worlds. The [dialogue check](results/dialogue.json) passed 360/360 queries in 60 scripted conversations. These checks do not establish open-ended conversation or an advantage over conventional storage.

The adapted models use 137,297 word-role parameters and 37,825 support parameters. The original small decoder, learned read comparator, statement interpreter and cellular write rule are unchanged. Python and browser inference agreed on 27,000 plan comparisons over 5,400 inputs. The lab runs offline and lets you inspect decisions, replay the grid and download traces.
