# What happened when people changed their minds?

On 36 short, hand-written chats, Recall 7.1 passed 18 checks for both the reply and its source, up from 13 for 7.0. **The original 7.1 checker also verified six outdated answers.** We tested a change after seeing those failures. It asked for clarification in all six cases. The number of correct replies stayed at 18.

## Frozen comparison

Both versions answered the same final question after the same scripted conversation. The [protocol](METHOD.md), [cases](cases.mjs) and [scoring rules](score.mjs) were fixed before probing the readers. Each release ran its own packed writer in WebAssembly, with 72 successful decodes in total.

| Measure | Cases | 7.0 | 7.1 before follow-up |
|---|---:|---:|---:|
| Retrieved the right user passage on an answerable request | 27 | 6 | 12 |
| Withheld explicit evidence on an unsupported request | 9 | 9 | 9 |
| Draft passed the wording test | 36 | 16 | 15 |
| Display passed the wording test | 36 | 16 | 19 |
| Display passed wording, retrieval and verification requirements | 36 | 13 | 18 |
| Verified an outdated answer | 36 | 3 | 6 |

All six new retrievals came from three plainly worded project names and three casual requests to return to an earlier topic. Neither version retrieved a qualifying source on any of the nine answerable noisy chats. All explicit source offsets led to real user text. In six cases that text was out of date.

| Checked replies by wording | Cases | 7.0 | 7.1 before follow-up |
|---|---:|---:|---:|
| Plain | 12 | 8 | 11 |
| Casual | 12 | 3 | 5 |
| Noisy | 12 | 2 | 2 |

Five chats gained a checked pass and none lost one. For example, in case 02 the project changed from Wren to Bellbird. Version 7.0 declined to answer. Version 7.1 correctly said “You called it Bellbird.” In cases 19 and 20 both versions mentioned the right subject. Only 7.1 also retrieved a matching passage.

The counts miss some details worth inspecting.

* In case 21 the 7.1 draft asked about sketching, as requested. The checked display switched the question to surfing, the latest topic.
* Both versions passed seven of nine unsupported requests. In case 23 both asked “Do you mean Jo Clarke or Jo Singh?” This is a useful clarification that the frozen wording test misses.
* In case 36 the assistant had suggested Echo and the user rejected it. Both displays still said “You were talking about Echo.” That reply was unverified. A reader can withhold explicit evidence while the writer still uses text from the transcript.

## Follow-up after seeing the results

Case 13 began with a project called Red Reef. The user then said “We’ve settled on Blue Cove instead.” The original 7.1 display verified Red Reef. The [follow-up check](../review.mjs) instead asked “I may have missed a change. What’s the current project name?”

The [replay](review.mjs) checked identical token inputs and reused the 36 recorded 7.1 drafts. The only display changes were three renames (13, 15, 27) and three moves or city corrections (16, 18, 30). All six became unverified clarification questions. Wrong verifications fell from six to zero on these cases. Each of those requests had an answer in the transcript, so each clarification still counts as a miss. Wording passes stayed at 19, and checked passes stayed at 18.

This was a **post-hoc replay on the same failures**. It cannot establish how often the new rule catches unseen corrections or asks unnecessary questions. The reader implementer wrote the cases. The three wording groups have different stories, so the score differences do not isolate the effect of spelling. The [older memory tests](../AUXILIARY.md) use a more structured vocabulary.

## Reproduce

Run the three [frozen study commands](METHOD.md#reproduction) first. From experiments/recall-six, replay the follow-up against the resulting drafts.

~~~powershell
node v71/wild/review.mjs ../../../recall71-work/wild
~~~

The reader and release directories each contain scores.json and per-case results. The separate review.json records the changed replies, warnings and before-and-after counts. The original scores and outputs are retained.
