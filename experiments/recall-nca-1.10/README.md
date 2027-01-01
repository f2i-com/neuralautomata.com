# Recall NCA 1.10

**Who does Orla follow?** On 16 new scripted conversations, the 1.10 reader answered **82.3%** of questions correctly. The same 1.9 checkpoints answered **51.3%**. The improvement comes from using a named person to look up a fact in the grid. The neural weights stayed fixed.

[Open the offline lab](viewer/Recall%20NCA%201.10.html) · [Lab guide](viewer/README.md) · [Reproduce the study](REPRODUCE.md) · [Published 1.9](https://neuralautomata.com/experiments/recall-nca-one-nine/)

![The lab traces the reference from Mara through the Follows field to Zita, then writes Sanjay’s report for Orla](viewer/preview.png)

## Change one word

> Gwen: Mara trusts Ivo and follows Zita.  
> Sanjay: Orla follows the same person as Mara.

Version 1.9 records that Orla follows **Mara**. In 1.10, Mara tells the reader **whose record to open**. Following that record leads to **Zita**. The comparison creates a new claim attributed to Sanjay. Change the verb under the transcript and watch which information carries over.

| Sanjay’s statement | Lookup in Mara’s record | Report about Orla |
|---|---|---|
| Orla follows the same person as Mara. | Follows → Zita | Follows Zita |
| Orla trusts the same person as Mara. | Trusts → Ivo | Trusts Ivo |
| Orla helps the same person as Mara. | Helps → Unknown | No new report |
| Orla trusts whoever Mara follows. | Follows → Zita | Trusts Zita |

The fourth example is available under **Two different fields**. In **A later correction**, Gwen changes her report after the comparison. Orla still follows Zita according to Sanjay. Only a new report or withdrawal changes Sanjay’s entry. This is a snapshot of what was said at that point in the conversation.

## How the lookup works

1. A [handwritten English grammar](comparison.py) identifies the recipient, the named reference, the field to read and the field to write. Ordinary claims still use the complete 1.9 reader. The new logic can handle attributes, relative clauses, short answers to pending questions, and some comparisons joined in one sentence.
2. The [session](dialogue.py) sends a seven-tick internal query through the existing 4 × 4 grid. It leaves the speaker’s conversational question and topic alone. At the opposite corner, it checks the neural readout and the evidence from individual speakers. A new claim needs one unambiguous value, a matching neural answer and an appropriate value type. Missing, disputed or degraded evidence blocks the write.
3. A successful lookup generates a normal statement for the current speaker. The result can itself supply a later comparison. The reader has no independent transcript index of facts. The lab’s evidence display shows what the lookup saw at that point in time.

**Does the stored value matter?** In [intervention tests](test_recall.py), the same words were replayed after changing the settled memory for Mara from Zita to Ivo in every cell. Orla’s answer became Ivo. Changing only the input corner still produced Zita in this trial. Changing just the output corner left a mixed signal after seven ticks, so the reader withheld the new report. Holding that corner at zero also prevented a write. These edits occur before the comparison. The lab’s separate grid probe edits the final state after the conversation.

## Independent conversation test

A separate author created [16 conversations](holdout/dialogues.txt) and [85 expected updates](holdout/facts.json) without access to the implementation. A script contains four speaker turns and six external questions. We ran the same scripts on five matched checkpoints. The table counts repeated outcomes on 96 distinct questions and 64 turns. An exact turn requires every intended update with its speaker, no extra updates and the correct final edit at each address.

| Challenge | 1.9 answers | 1.10 answers | 1.9 exact turns | 1.10 exact turns |
|---|---:|---:|---:|---:|
| Shared relationship targets | 51/120 | **95/120** | 30/80 | 60/80 |
| Colour, city and job | 60/120 | **110/120** | 40/80 | 70/80 |
| Distant references, chains and corrections | 75/120 | **120/120** | 45/80 | 80/80 |
| Multiple sources and incomplete evidence | 60/120 | **70/120** | 35/80 | 40/80 |
| **Overall** | **246/480** | **395/480** | **150/320** | **250/320** |

The increase was **31.0 percentage points** for answers, with a 95% paired bootstrap interval of +20.6 to +40.8 points across scripts. Exact turns increased from **46.9% to 78.1%**. Version 1.10 recovered 365 of 425 expected updates, with ten extra writes. It answered 79 of 96 questions correctly at each checkpoint. The small, constructed test set measures these kinds of comparisons. It is too narrow to estimate accuracy in unrestricted conversation.

### Which parts helped?

| Condition | Correct answers | Exact turns |
|---|---:|---:|
| Frozen 1.9 | 246/480 | 150/320 |
| New parser, use the named person as the relationship target | 320/480 | 190/320 |
| New parser, look up the most recent subject | 325/480 | 195/320 |
| New parser, read the named field directly at the input cell | 395/480 | 250/320 |
| **1.10, read the named field at the opposite corner** | **395/480** | **250/320** |
| Supply labelled updates to the same grid | 480/480 | 320/320 |

Choosing the named reference and retrieving the correct field mattered. Reading directly at the input cell tied the routed query on intact conversations. The test gives no accuracy advantage to the seven-tick route. The intervention tests distinguish which cell supplies the answer. The perfect run with labelled updates puts the remaining errors in how these scripts were interpreted.

[Controlled trials](stress.md) held the intended facts fixed while changing how the second speaker expressed them. In the 480 trials with a positive named comparison, 1.10 wrote every intended update. Version 1.9 had no exact histories in those trials, even though 30 final answers happened to be right. Both passed all 480 fully explicit controls. Version 1.10 also passed all 300 no-write cases. Across the eight older panels, 1.10 gained 30 correct question outcomes over 1.9 and lost none out of 3,120.

## Where the reader fails

**Some missing reports look like agreement.** In script d04 the earlier reader missed “I have Éva down as liking green.” That left only red in memory. A later comparison copied red to Lúcia even though the speakers disagreed about Éva. Version 1.9 happened to get Lúcia’s question right by leaving her colour unknown. This one question accounts for all five regressions on the new set. The guard checks only evidence that reached the grid.

**A symmetric comparison may have no clear direction.** “Rafi and Edda follow the same person” requires working out which person already has a known target. The current reader can miss this construction. It also misses some hedged reports, references to written notes and withdrawals. Hearsay is particularly sensitive to whether a script treats it as a speaker’s report.

The existing grid has slots for 16 people, including relationship targets, and eight speakers. Each speaker can store one current value for each person and field. Colour, city and job each have four possible values. The other three fields cover trust, help and following. A speaker can replace a target but cannot keep an arbitrary set of simultaneous targets in one field. Earlier limits on pronouns and short replies still apply.

[Answers](results/answers.csv) · [Turn-level errors](results/sentences.csv) · [Lookup and parser traces](results/decisions.csv) · [Paired results](results/scores.json)
