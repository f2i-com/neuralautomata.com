# Language NCA 1.5

**On an independently written English test, 1.5 followed both the original and edited paths on 112 of 120 questions. Version 1.4 solved 95.** The biggest gain came when the intermediate verbs appeared in a different order from the required reads. Performance rose from 46/64 to 61/64.

The support classifier declined both phrasings of 36/48 unsupported requests, up from 29/48. Some further requests failed to produce a valid plan. The distinction matters when measuring what the classifier learned.

[Open the offline lab](viewer/Language%20NCA%201.5.html) · [Try a conversation](REPRODUCE.md) · [Study design and controls](METHOD.md) · [Date experiment](DATES.md) · [Published 1.4](https://neuralautomata.com/experiments/language-nca-one-four/)

![Two phrasings of a mixed clause lead the new reader to Perth. The older reader takes a detour to Sydney.](viewer/preview.png)

## A pronoun that changes the route

Keep the evidence fixed and switch between **Pronoun** and **Name** in the lab.

> Start with Lance. Find the person helped by the one he trusts.

> Find the person helped by the one Lance trusts.

With either wording the first step is to look up whom Lance trusts. That leads to Alice. The next step asks whom Alice helps. The older reader missed the role of *one* in the pronoun version and started by asking whom Lance helps. Both paths have evidence. On the six-read preset, the old error returns Sydney and the intended path reaches Perth.

The two versions use **the same learned ordering network and the same memory rule**. The updated word classifier gets more practice with active and passive clauses, embedded references and pronouns. Its wider context includes four tokens on either side. A separate support classifier learns from groups of related questions.

## Fresh evaluation

A separate AI author wrote [120 supported questions](challenge/panel.json) and [48 pairs of unsupported requests](challenge/unsupported.json) from the schema without seeing training examples or model outputs. We froze the reader and scoring code before testing. A correct positive requires every person, field, value and evidence source to match before and after one report changes. The model receives the question and registry only.

| What passed | 1.4 | 1.5 |
|---|---:|---:|
| Complete paired paths | 95/120 | **112/120** |
| Reordering subset | 46/64 | **61/64** |
| Six-read questions | 13/20 | **18/20** |
| Standard wording on the same worlds | 120/120 | 120/120 |
| Direct classifier declines | 71/96 | **81/96** |
| Both phrasings declined by the classifier | 29/48 | **36/48** |
| No lookup issued, including invalid plans | 76/96 | **86/96** |
| No lookup issued for either phrasing | 32/48 | **40/48** |

The new reader gained 21 positive questions and lost four. In [P009](results/fresh.json), “Take the person Zoe follows. Which city is home to whoever is followed by the person they help?”, 1.4 read *follows → follows → helps → city*. The new reader correctly read *follows → helps → follows → city*.

| Depth, including the final read | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---:|---:|---:|---:|---:|---:|
| 1.4, out of 20 | 19 | 19 | 17 | 14 | 13 | 13 |
| 1.5, out of 20 | 18 | 20 | 20 | 19 | 17 | 18 |

An independent author can still reuse familiar phrases. After removing questions that matched earlier supervised streams or panels with names, case and punctuation normalised, complete paths improved from **78/103 to 95/103**. On the 90 remaining unsupported prompts, the system issued no lookup on 80, up from 70. Both wordings remained unmatched for 42 pairs. Among those, both were declined or produced no plan in 35 cases, up from 29. [Overlap audit](results/overlap.json)

## What is still difficult?

* **Wrong answers to unsupported questions.** Ten of 96 requests passed the gate and produced a plan. One asked for the job of Liam's mentee. The memory has no mentor relationship. The gate recognised both formulations for only two of six missing-relationship pairs. [Unsupported prompts and scores](results/unsupported.json)
* **Historical language.** Both “What city was home to that person in 2012?” and “Which city was home to that person in 2012?” now trigger a decline. The [384-prompt date study](DATES.md) found that 40/48 historical prompts using a present-tense question followed by *as of* and a year still slipped through. Both readers also declined all eight valid questions prefixed with “Question number 2012”.
* **Missed valid requests.** Of eight positive misses, four involved the goal, two the order and one the set of links. The support classifier blocked another correct plan for “Of all the colours, which does Nico like best?” [Error analysis](results/diagnosis.json)
* **Older wording.** Results on the second 1.2 wording set fell from 109/144 to 102/144 and the 1.3 set fell from 118/144 to 116/144. The gains are uneven.

## Earlier and controlled checks

| Test | 1.4 | 1.5 |
|---|---:|---:|
| First 1.4 panel | 97/144 | 135/144 |
| Reordering subset of that panel | 38/76 | 72/76 |
| Second 1.4 panel | 66/72 | 68/72 |
| Mixed active and passive in one phrase | 491/500 | 500/500 |
| Mixed instructions in sequence | 494/500 | 500/500 |
| Controlled paths with edits, deletion and conflict | 600/600 | 600/600 |
| Middle-verb counterfactuals | 2,700/2,700 | 2,700/2,700 |

The mixed tests cover 3, 6, 12, 24 and 48 reads with a widened registry. The new heads trained on paths through five reads. The longer tests use a narrow generated grammar and were available during development. The normal lab and command line stop at six reads. See the [full length results](results/audit.json).

The controlled conversation checks passed 300/300 direction and edit scenarios and 360/360 scripted queries. These use an existing statement reader, fixed registry and explicit dialogue rules. No advantage of cellular memory over the exact store was measured. The experiment tests interpretation of a limited set of factual requests.

## Evidence and code

[Methods](METHOD.md) · [Implementation](reader15.py) · [All scores](results/scores.json) · [Protocol](protocol.json) · [Input hashes](freeze.json) · [Reproduce](REPRODUCE.md) · [Lab guide](viewer/README.md)

The final JavaScript checks matched the Python plans in 25,680 comparisons over 5,136 inputs.
