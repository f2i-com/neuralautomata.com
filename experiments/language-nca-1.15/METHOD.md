# Language NCA 1.15 study design

## The failure in 1.14

The previous question router treated any question mark as a read-only turn. A separate restriction excluded double quotes. All 40 occupation edits in its independent panel used quotation marks. Removing the marks in a diagnostic recovered 28 direct reviews and eight additional correct candidates. Blind punctuation removal risks acting on someone else's words. This study tests that risk alongside correct changes.

## Interpretation and review

The [original 1.15 writer](writer115.py) and [revision](revision/writer.py) use a shared entry point before the ordinary 1.14 writer handles a turn. The inherited Python and JavaScript decoders in this folder expose an optional hook for this purpose. The 1.14 comparison runs with the hook inactive.

1. Replay the effective history of just this speaker. One candidate must match two distinct typed values and an active old value. Registered participants disambiguate an explicit subject. Ambiguous or stale updates can be refused. Ordinary questions, new statements, pending claims and single-value corrections retain the previous components. Fully named unquoted declarative corrections normally use the older full-claim editor. The revision also recognises common headings and imperatives.
2. The writer distinguishes quote marks around individual words from a quotation spanning a command. It excludes quoted commands, selected attribution and negation cues, and questions ending in a question mark. The second version adds attribution checks. These are programmed decisions. A rule can produce an interpretation score of one. That number is not a calibrated neural probability.
3. For a candidate pair the two values get the same placeholder, indicator and embedding. Other recognised participants get a neutral person placeholder. The new network receives both clauses, punctuation and relative positions. It scores other, reported, edit and tentative. Two token outputs estimate the destination and source of a correction. The difference of those two logits is compared across the two slots. A sigmoid of half the difference between the higher and lower margins supplies the displayed destination preference. The model can make confident mistakes.
4. The combined edit and tentative scores must reach 0.72 and the destination preference must reach 0.86. If the requested value already matches the active report there is no proposal. An edit score of 0.88 sends a change directly to review. Other accepted changes need a yes first. Repeated proposals for one address can block the draft.
5. The inherited [replacement check](review113.py) and [direction check](review114.py) are applied before review. The writer removes individual quote delimiters only for that check. In the revision it can isolate the two operands of “replace A with B” when a qualifying phrase follows. The evidence retains the user's wording and Unicode offsets. The question portion of a mixed edit is context for the change. The system does not promise to answer both clauses.
6. The offline application also runs a [later review check](review115.py), described below. The user must explicitly approve each eligible claim. Writes append evidence to [SoftN XDB](XDB.md), including the earlier sequence number. A question about an existing record never authorises a write.

Each draft has one speaker and one effective date, up to twelve one-line messages of 180 characters and 48 tokens, and up to six claims. There are twelve person identifiers, four sources, three directed relationships and four supported values for each of city, colour and job. The underlying language reader, reference network and cellular rule stay fixed.

## Training

Each fit adapts a network of 178,694 parameters. The first starts from the matching 1.14 direction checkpoint. The second starts from that seed's first 1.15 fit. The input combines 192 frozen decoder features and 256 spelling features with six argument and six field indicators. A projection to width 80 feeds contextual layers of widths 96, 80 and 64. The two token heads share contextual features with the pooled four-way classifier.

| Phase | Steps | Batch | Messages per seed | Initial learning rate |
| --- | ---: | ---: | ---: | ---: |
| [First fit](train115.py) | 2,400 | 128 | 307,200 | 0.0011 |
| [Second fit](revision/fit.py) | 1,650 | 128 | 211,200 | 0.0009 |

Both fits use AdamW with weight decay 0.012, feature dropout 0.05, gradient clipping at 1 and a cosine schedule ending at 0.00008. Training combines four-way cross-entropy and 1.4 times masked token loss with positive weights of 6. The app uses the preselected seed 11. We kept seeds 23 and 47 as replications.

The [first generator](language115.py) mixes abbreviated corrections, quoted labels, uncertain alternatives, reports and question-led edits. On the [first panel](challenge115/README.md) the network often treated field descriptions and longer contexts as signs of reported speech. Given the argument positions alone, it labelled 104/144 quoted corrections as reports. It picked the intended destination in 124/144.

The [second generator](revision/generator.py) adds field names, headings, both positions for attribution and varied lengths to the different message classes. It samples the first generator for 22% of its messages. This change was informed by the first panel. We revised both training and routing, so the second study cannot attribute the entire gain to either in isolation.

## Two independent tests

Separate agents wrote [panel one](challenge115/panel.json) and [panel two](second115/panel.json) without seeing either implementation, prior tests or training language. Each panel has 36 sets of six messages covering every ordered pair of distinct fields. Every field occurs six times in each role. The models, inputs and scoring protocols were pinned before scoring each panel. See the [first manifest](eval/frozen115.json) and [second manifest](revision/frozen.json).

Each case runs with four assignments of registered names, source and values. Target order alternates. Source, order and values are not independently randomized factors. Each of the six alternatives starts with the same two 2012 facts about one person. In 2018 the speaker can correct quoted labels, report someone else's words, ask and correct in one message, ask only, issue a short correction or reverse it to request the saved value.

The primary score compares the complete ordered proposal list including source, subject, field, value, linked event sequence, mode and disposition. A positive requires exactly one correct edit ready for individual review. A negative requires no proposal. A missed negative can count as silence, so a stricter comparison also requires explicit recognition of the reported speech, question or already-saved destination. Paired success requires both the instruction and its control to be correct.

| Model on second panel | Exact messages / 864 | Both sides / 432 | Unwanted eligible changes |
| --- | ---: | ---: | ---: |
| 1.14 | 445 | 60 | 47 |
| First 1.15 fit | 570 | 165 | 27 |
| Revision, seed 11 | 709 | 297 | 27 |
| Revision, seed 23 | 705 | 297 | 31 |
| Revision, seed 47 | 721 | 305 | 27 |

Requiring explicit interpretation gave 280/432 pairs for the primary revision. Allowing extra confirmation gave 315/432. The labels in the [full score file](revision/score.json) use “first” for the first 1.15 fit and “1.15” for the revision. On the [first panel](results/score115.json), “1.15” denotes the first fit. Its direct score was 538/864, compared with 444 for 1.14. A control that stripped punctuation before running 1.14 scored 368 and exposed 104 unwanted changes to potential approval.

The overlap audit masks known names and values, folds case, drops punctuation and normalizes indefinite articles. It compares complete utterances. There were no matches in the original panel. In the [second audit](revision/overlap.json), two messages from the same set matched normalized training messages. Excluding the whole set leaves 689/840 correct messages and 289/420 correct pairs for the revision. The audit does not exclude familiar fragments or overlap with earlier pretraining.

A diagnostic in the second panel supplies the correct value positions directly to the new network. It picked the intended destination for 136/144 quoted corrections, 144/144 mixed corrections and 132/144 short edits. This bypasses address selection, routing and review. These are not end-to-end results.

## XDB outcomes

Each study writes and reopens 288 seed events in a disposable file. Trial identifiers isolate histories. Each message has three independent reply branches. The simulator says no, unsure or yes to all clarifications, then approves every eligible action. It reconstructs each branch from its seed records and only its own appended records after reopening XDB.

| Reply in second study | Appended | Correct current target / 864 | Unwanted changes |
| --- | ---: | ---: | ---: |
| No | 324 | 716 | 20 |
| Unsure | 324 | 716 | 20 |
| Yes | 349 | 727 | 27 |

The 20 errors on the no and unsure branches were proposals offered directly for review. There was no clarification to decline. A human can still skip them. Seven more reports reached the simulated ledger when every clarification was accepted. All historical 2017 values and all unrelated fields were preserved across the 2,592 branches. The experiment queries the 4 × 4 cellular grid at supplied addresses. It does not measure independent question planning or a benefit over other data stores.

## Additional checks and limitations

On the earlier public 1.14 test, the revision sent 232/240 short edits directly to review and left all 240 reversals alone. Total exact outcomes were 827/960. These are [development controls](revision/continuity.json). Another agent wrote 24 pairs of unquoted instructions and retellings. The revised system got 21 pairs right. Two retellings could produce a change under automatic approval.

After both main tests, we added lexical checks of attribution, removal and destination cues in the lab and terminal. They only veto drafts. Rechecking the same messages blocked the 27 unwanted proposals on the second panel and both unquoted retelling errors. The resulting 736/864 is a regression check, excluded from reported model scores. This conservative rule can also reject “Keep Perth? I meant Sydney.”

A final independent agent supplied [16 new pairs](eval/transfer115.json) after the review check was added. The lab policy got nine pairs exactly right and 11 intended values with extra confirmation. It left 14 of 16 controls untouched. Two hypotheticals reached confirmation with and without the veto. This small city-only diagnostic used one ledger and was not screened for training overlap. The user still has to confirm and approve an update. No trial here authorised writing to a live knowledge base.
