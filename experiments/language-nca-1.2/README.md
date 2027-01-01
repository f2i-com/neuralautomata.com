# Language NCA 1.2

**The decoder learned to tell “Who is trusted by Alice?” from “Who trusts Alice?”** The first question asks for Dana. The second asks for Lance and, after one more report, Orla. In the new independent study, the decoder recovered both the original and edited path on **54 of 144** differently worded requests, up from **13** for 1.1. All 600 controlled pairs still passed, including 100 with six reads.

A separate length experiment reached 48 reads on ordered instructions. Wording is the sharper limit. Only 2 of 24 unfamiliar six-read questions passed on the independent panel. Rearranging two nested operations can break a plan that would have worked with dozens of reads in order.

[Open the offline lab](viewer/Language%20NCA%201.2.html) · [Try the direction experiment](viewer/Language%20NCA%201.2.html#direction) · [Run a conversation](REPRODUCE.md) · [Inspect the evidence](results/transfer.json) · [Published 1.1](https://neuralautomata.com/experiments/language-nca-one-one/)

![The two decoders interpreting the same city question](viewer/preview.png)

## Ask Alice

Use **Direction** in the browser. The lab starts with four facts. Lance trusts Alice. Alice trusts Dana and follows Mara. Mara lives in Darwin. Change the question without changing these facts.

| Question | 1.1 | 1.2 |
|---|---|---|
| Who does Alice trust? | Dana | Dana |
| Who is trusted by Alice? | Unknown | Dana |
| Who trusts Alice? | Unknown | Lance |
| Where does the person Alice follows live? | Darwin | Darwin |
| What city does the person Alice follows call home? | Mara | Darwin |

Enable the other reporter. “Who trusts Alice?” now returns **Lance and Orla**, while the outgoing question still returns Dana. Check the **Evidence** tab to see where each reader places the city lookup.

The decoder chooses the direction. A programmed reverse lookup scans the registered people and returns all confirmed matches, with their reporting sources. A disputed outgoing value is excluded. An empty result means no known match. Reverse lookup is a terminal operation. The system cannot generally continue along several branches. One logical reverse step costs up to twelve ordinary reads in the lab.

The [direction probes](results/dialogue.json) used 100 worlds each for trust, following and help. All 300 passed active, passive and reverse questions, including two incoming matches, a dispute, a correction and a withdrawal. These probes deliberately use familiar language. The five examples above informed development.

## What changed

The frozen 1.1 model embeds each word. A new **81,613-parameter** network uses those features, character patterns, neighbouring words and a summary of the question to label the role of each word. It can recognise a goal such as “city” before the named person. The executor keeps the links in their textual order and applies the goal last. The registered name supplies the start. Training used a maximum of **three reads**.

The simple postponement idea also helped. Without any retraining, moving a field from immediately before the starting name to the end reproduced **64/72** correct plans on the old panel, compared with 55/72 previously. Incorrect but valid answers rose from five to six. Moving a word alone cannot determine the direction of trust. [Training and controls](METHOD.md)

## How much transfers to unfamiliar English?

Two separate AI authors wrote and checked panels of 144 questions each, without seeing the models. These are internal diagnostics. The second set was sealed specifically for the expanded system. Its author included nested descriptions, passive clauses, pronouns and requests split across sentences. The model receives only the question and a shuffled name registry. A correct pair requires all persons, fields, values and sources to match twice, before and after one change to the facts.

| Reads | 1.1 | Move one field | First 1.2 model | Expanded 1.2 |
|---|---:|---:|---:|---:|
| 1 | 8 | 10 | 20 | 21 |
| 2 | 5 | 8 | 18 | 14 |
| 3 | 0 | 1 | 7 | 7 |
| 4 | 0 | 0 | 5 | 6 |
| 5 | 0 | 0 | 4 | 4 |
| 6 | 0 | 0 | 3 | 2 |
| **Both paths /144** | **13** | **19** | **57** | **54** |

The expanded reader gained 42 questions and lost one relative to 1.1. The net difference is 28.5 percentage points. A paired bootstrap over the 144 questions gives a 95% interval from +20.8 to +36.1 points. The questions share language patterns. This interval describes variation within this panel only.

The first model scored three more pairs than the expanded model here. We kept the expanded model because it supports inverse queries and recovered the original 1.0 regression. We chose it before opening the second panel. Two other training streams reached 59 and 63. Rephrasing the very same 144 questions in canonical form gave both 1.1 and 1.2 **144/144** correct plans. [Second panel](challenge/README.md) · [All paired traces](results/expanded-panel.json)

**Wrong answers remain a concern.** The expanded reader rejected eight of the 144 valid questions and issued 82 incorrect plans. On 30 separate unsupported questions excluding reverse requests it rejected only 8, versus 11 for 1.1 and 3 for the first model. Check the interpreted plan before trusting an answer. [Unsupported requests](results/expanded-negative.json)

### Regression checks

| Check | 1.1 | Expanded 1.2 |
|---|---:|---:|
| Original 72 wording questions, now known | 55/72 | 72/72 |
| First 144-question panel, used in the subsequent investigation | 9/144 | 49/144 |
| Controlled pairs, all four evidence conditions | 600/600 | 600/600 |
| Four-read middle-verb paths | 2,700/2,700 | 2,700/2,700 |
| Archived pilot writes, original and edited answers | 583/600 | 583/600 |

The first 1.2 model got 58/144 on its own [sealed test](FRESH.md) and 71/72 on the known set. It also rejected all 150 archived questions with the opening phrase “By the way”. The expanded model recovered every intended plan. The 17 remaining failed pairs involve the earlier statement reader. [Archived replay](HISTORY.md)

## How far can it go?

The [depth study](LENGTHS.md) lifts the browser limits and widens the registry to 64 and 128 people. It keeps the trained weights and changes the number of memory channels. Each length used 100 routes per registry size, two question styles and four states of memory. All **2,000 plans and 8,000 paths** passed, including edited cities, reroutes and missing facts. A 48-read path includes 47 relationships and a final city lookup.

An exploratory stress test varied the wording of individual links. At 48 reads, just **7/100** of those plans survived. In a separate condition, **0/452** prompts requiring the model to reorder nested pairs of verbs passed. The reader also included quoted distractor verbs in the plan. It can postpone the final goal, but it still needs a way to order intermediate operations by meaning.

## Can facts share a grid?

The [shared memory experiment](SHARED.md) sends an address and a value across one common 4 × 4 grid. With 128 address components and eight reports, it recovered 96/96 facts with no false reports on 3,360 empty probes. Interference increased with load. At equal persistent array storage for 64 facts, the shared rule recovered **494/768** reports versus **768/768** for the original isolated planes. The lab retains those isolated planes. We have no evidence of an advantage over an exact store.

## Conversation

Run [the local chat](chat.py) to supply statements, follow up with a pronoun, correct a value, ask about another person or withdraw a report. A small explicit dialogue wrapper tracks one focus, the last plan and each speaker’s previous write. It asks for a name when a pronoun follows several possible answers. On 60 scripted variations the reader answered 360/360 follow-up questions. These use the same short conversation structure. Open-ended dialogue, historical facts and arbitrary pronoun resolution remain unsolved.

[Reproduction guide](REPRODUCE.md) · [Browser controls](viewer/README.md) · [Detailed method](METHOD.md)
