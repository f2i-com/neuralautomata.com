# Recall NCA 1.6 · Conversation and changing memories

[Open the offline lab](viewer/Recall%20NCA%201.6.html) · [Lab guide](viewer/README.md) · [Fresh questions](finalpanel/dialogues.txt) · [Transplant study](transition/README.md) · [Reproduce](REPRODUCE.md) · [Published 1.5](https://neuralautomata.com/experiments/recall-nca-one-five/)

**Recall 1.6 answered 293 of 300 questions correctly on the final English test, up from 168 for 1.5.** That is 60 distinct questions, each tested against five training seeds. The new system handles an interrupted correction by remembering which person and field the speaker last discussed. It still gets some sentences backwards.

![The side-by-side lab shows Perth in 1.5 and Hobart in 1.6 after an interrupted correction](viewer/preview.png)

## Try a correction

Noor says Zoë lives in Perth. Jin and Ana talk about other people and jobs. Noor then says “Actually, make that Hobart.” The new system uses the last subject and field for Noor to change Zoë’s location. Ask what Zoë does for work. Her job should be unchanged.

Select **Compare readings** to see how each version treated a line. Try “I take that back” after a disagreement, or name a superseded claim in a withdrawal. The revised system checks a quoted value against the reporting speaker’s current row in the input cell. An outdated quote cannot erase a newer value in that row. A simple withdrawal without a quoted value removes the current report about that field.

## What improved?

The [final panel](finalpanel/README.md) was written separately, without access to the implementation, prior examples or results. Its 12 dialogues contain 81 statements and 60 scored questions. We froze the text before evaluation and kept one live session per dialogue. Each version receives the identical turns in order. Rejected questions count as errors. Reported counts include repeated questions across five seeds.

| Group | 1.5 | 1.6 without discourse context | 1.6 |
| --- | ---: | ---: | ---: |
| Direct questions | 75/75 | 75/75 | 75/75 |
| Unfamiliar phrasing | 13/75 | 69/75 | 69/75 |
| Pronouns | 50/75 | 35/75 | 75/75 |
| Corrections | 30/75 | 74/75 | 74/75 |
| **All answers** | **168/300 (56.0%)** | **253/300 (84.3%)** | **293/300 (97.7%)** |
| **Perfect sessions** | **20/60** | **43/60** | **53/60** |

The five 1.6 checkpoints scored 59, 59, 59, 59 and 57 out of 60. This is a small authored panel in six domains. It does not measure open-domain conversation. [Per-seed results](results/final.csv) and [individual turns](results/final_turns.csv) include failures.

**The context control matters.** Removing the topic, speaker-specific field and pronoun bindings cost 40 answers in the pronoun group. It made no difference in the final correction group. The expanded sentence model and explicit correction handling were sufficient for those particular examples. Other tests below include brief corrections that require context.

**The clearest failure** was “Davi is the one Maël follows.” Every model stored Davi as the follower. They then answered Unknown when asked whom Maël follows. Seed 5 also missed one question about Åsa’s occupation and one about Ivo’s. The lab exposes the parsed roles because a high score can follow a wrong interpretation.

### Development checks kept separate

1. Replaying the older 1.5 records gave 386/450 on 1.5 and 450/450 on 1.6. We knew these examples during development. See the [paired replay](results/paired.csv).
2. An [initial independent panel](heldout/README.md) gave 188/300 on 1.5 and 266/300 on the first 1.6 implementation. All five runs missed paired pronouns such as “He helps her” in one of the dialogues. Repeating a whole claim inside a retraction could also reinforce the very fact being withdrawn. [Initial results](results/initial.csv)
3. We revised the context rules and added a check for quoted claims without retraining the weights. This gave 300/300 on the same panel. That is a [regression result](results/heldout.csv). The separate final panel above is the test of how well the changes carried over.

## How the language model works

The shared cellular update and object reader are frozen at the corresponding [1.5 checkpoint](https://github.com/f2i-com/neuralautomata.com/tree/f3c8a0e01b5c81d6f3c9f94e9a9b01364ca6cacb/experiments/recall-nca-1.5). The model still has six single-answer relationships per person and per speaker. One speaker can update or withdraw their own report. Any disagreement between active reports gives Conflict. No report gives Unknown.

* **Learned sentence processing.** A 25,839-parameter network classifies the speech act, relationship and token roles. Training varies word order, modifiers, phrasing and omitted subjects. A correction can now have a missing field. The network sees token categories for names, colours, places and jobs. It never sees the expected answer.
* **Engineered interpretation.** Speaker attribution, simple negation and speculation checks, contrast phrases, domain values and explicit withdrawal cues use rules. The grammar recognises one short sentence per line. It has a fixed set of four colours, four cities and four jobs. A new person generally needs a capitalised single-token name on first mention.
* **Discourse context.** The system retains the recent subject, the last person and relationship each speaker reported on, a recently mentioned pair of people, and pronoun cues grounded in previous turns. A pair such as “He helps her” is accepted only when those cues yield one assignment. Language cues can be wrong. We do not infer pronouns from someone’s spelling. The cues are separate from the grid and store no property table or transcript.
* **Cellular memory.** Reports enter the upper-left corner of the 4 × 4 grid. A query takes seven ticks, including six neighbour hops, to reach the opposite corner. The live Python interface retains the resulting state. The browser replays editable transcripts. It compares the same question independently on the two versions.

The 16-person and eight-source limits are explicit. New names use orthogonal slots in registration order. Eviction clears outgoing and incoming references, pending signals and affected context. The grid has 1,376,256 bytes of persistent float32 matrices in Python, excluding the separately stored names, discourse context and travelling messages.

## When two agreeing sources look like a conflict

![The transplant lab compares the frozen answer with evidence and motion at the same read tick](viewer/transition.png)

Open **Transplants**, select both banks at the input corner, and compare waits **0**, **21** and **64**. The two sources initially agree that Will trusts Maya. An operator replaces that one projected association with Bill in both source banks at the input. All other cells still hold Maya.

At wait 21 the query completes at tick 28. Each bank then carries about 50.053% Maya and 49.947% Bill. They agree almost exactly, yet frozen 1.4 seed 1 gives **77.66% Conflict**. All five frozen checkpoints reproduced this transition at the same peak tick. The other 63 answers stayed correct on every one of 1,300 probes, giving 81,900 bystander checks.

The new diagnostic reports two things separately. It asks whether the sources agree, disagree or have no evidence, and whether the projection is **Unsettled**. Agreement on a mixture does not establish which name should be returned yet. A real disagreement can also be in motion. The original answer remains visible.

| Available observations | Joint accuracy on synthetic probes |
| --- | ---: |
| Current reader projection alone | 87.42% |
| Current projection and recent history | 97.30% |
| Recent history plus input and neighbouring cells | 99.56% |

The strongest model got every wait correct on 542 of 675 trajectory replays. It has access to the input corner at scoring time, a nonlocal measurement. With mixing disabled it wrongly marked all 1,950 stationary stress cases as changing. A simple distance rule also worked well with upstream access. These measurements support the usefulness of those observations. They do not establish that a learned classifier is required. [Detailed study, controls and limitations](transition/README.md)

### Connecting the experiments

A [combined test](combined.py) fills all 16 people with four known and two unknown fields each, corrects a location, transplants a separate two-source trust report, creates and resolves a real disagreement, erases a downstream patch, waits for recovery, asks 128 live questions and reuses a name slot. It also repeats the run with each intervention omitted in turn. Every measured stage passed on all five seeds, including the 96-field probes. The same constructed history is reused across seeds.

The ordinary 1.5 value reader still reported Conflict at wait 21 in the combined run. The two-source diagnostic correctly identified agreement in motion there. This extra head is a separate measurement on the affected two-source field. It does not replace the normal eight-source answer in the conversation tab. [Combined stages](results/combined.csv) · [Per-tick evidence](results/combined_trace.csv)

[Reproduction guide](REPRODUCE.md) · [Offline controls](viewer/README.md) · [Full transplant results](transition/summary.csv)
