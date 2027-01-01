# Language NCA 1.7

**Where did Vera live in 2012?** Language NCA 1.7 can use dated reports to answer a historical question. It also learns whether a number belongs to a question label or specifies the year to read. On 64 new prompts with both numbers, the reader returned the correct historical path in 47 cases.

[Open the offline lab](viewer/Language%20NCA%201.7.html) · [Lab guide](viewer/README.md) · [Method](METHOD.md) · [Reproduce the results](REPRODUCE.md)

![The six-read lab identifies ticket 2019, reads through 2012 and reaches Vera in Perth.](viewer/preview.png)

## Try changing time

Choose **Ticket** and **ID + year**. Leave the six reads and reports unchanged. Select a year in the question to move through the timeline. The first read is whom Lance trusts. When that relationship changes, every subsequent address can change too.

| Effective year | First contact | Last person | City |
|---|---|---|---|
| 2004 | Alice | Vera | Darwin |
| 2012 | Alice | Vera | Perth |
| 2017 | Dana | Otis | Hobart |
| 2022 | Dana | Otis | Sydney |

Try setting the ticket number and year to the same digits. Then edit the 2012 report or reroute the first relationship in 2024. Later events should have no effect on a 2012 query. You can inspect the selected year, each read, its evidence and the individual writes to the grid.

## Independent results

An independent author wrote [64 groups of four questions](challenge/README.md) without looking at the model or training prompts. We pinned the reader, selection rules and scoring program before opening the questions. Every group has its own people, dated reports and distinct past and current answers. A correct result requires the starting person, every ordered field, the exact time and the complete trace including sources in **three** versions of the world. We changed the old answer and the current answer separately.

| Required outcome | 1.6 | 1.7 |
|---|---:|---:|
| Current answer | 63/64 | 63/64 |
| Current answer with unfamiliar identifier wording | 32/64 | **49/64** |
| Historical answer | Unavailable | **53/64** |
| Historical answer with an identifier | Unavailable | **47/64** |
| All four correct together | Unavailable | **41/64** |

Version 1.6 was designed to decline historical requests. This study requires answering them. The two versions share the current-question task. On numbered current questions, 1.7 gained 19 correct paths and lost two. The increase was 26.6 percentage points, with a paired bootstrap interval of 14.1 to 39.1 points on these 64 groups.

The [overlap check](OVERLAP.md) found no verbatim repeat among the 256 questions. Masking names and numbers and dropping punctuation produced 23 whole-question matches with training or archive data. None of the 128 prompts containing identifiers matched under those transformations. Similar phrases can still appear in both datasets.

## What worked and what failed

In H001, the reader answered “As of 2012, which city did Ana live in? File the answer under library slip 1985.” with Darwin. A correction to 2012 changed that answer to Hobart. Changing only the latest report left the old answer at Darwin. The unqualified question originally returned Sydney.

In H049, the reader followed trusts → follows → helps → city for 1988, even though the request number 2017 came first. Across prompts containing both numbers, always choosing the first number would have produced 20 correct paths. Choosing the last would have produced 27.

Two limitations stand out.

* **Understanding the label.** In H041 the expression “inquiry logged as 1997” prompted a lookup for 1997. The intended answer was current. In the 64 numbered current requests, 12 produced no plan and three produced an incorrect plan.
* **Preserving repeated operations.** H040 asks “In 2010, the person Nico trusted also trusted someone. Whom did that last person trust then?” The reader selected 2010 but emitted only two of the three trust reads. Of the 64 historical requests with identifiers, 15 were blocked and two ran an incorrect plan.

In a [follow-up check](results/shifts17.json), setting every identifier equal to the requested year left all 64 decisions and traces unchanged, including the failures. The 47 correct cases also tracked a change to a year before any report and to one after the latest report. These variations use the same 64 groups as the original test.

## Earlier experiments and limits

On [archived plans](LEGACY.md), numbered questions improved from 29/48 to 38/48. The new reader formed 39/48 historical plans. On the older unsupported set, 84/96 prompts produced no executable plan, down from 86/96. That regression matters because a valid-looking read can still answer the wrong question.

The [controlled tests](PRESERVATION.md) retained 600/600 edited worlds, 2,700/2,700 middle-verb trials and 600/600 dated paths at one to six reads. The dated control uses one fixed phrasing. The [expanded registry audit](results/audit.json) retained 500/500 deep mixed paths through 48 reads. The interactive reader accepts up to six reads. Independent historical wording was tested through four.

This is a small, controlled language experiment. History lives in an explicit event log. Code replays the reports eligible for the selected year into a 4×4 cellular memory. The learned reader selects the year and predicts the ordered fields. It cannot recover events that were never recorded. The exact store matched the grid on these tests, so the experiment leaves the benefit of cellular storage open.

[Main results](results/scores.json) · [All questions, reports and traces](results/traces.json) · [Training and scoring protocol](protocol.json)
