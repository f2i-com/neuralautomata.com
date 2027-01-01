# Recall NCA 1.5 · English conversations and memory edits

[Open the offline lab](viewer/Recall%20NCA%201.5.html) · [Lab guide](viewer/README.md) · [Reproduce](REPRODUCE.md) · [Fresh dialogues](fresh/README.md) · [Memory experiments](reference/README.md) · [Published 1.4](https://neuralautomata.com/experiments/recall-nca-one-four/)

**The grid handled unfamiliar names and up to eight speakers. Reading ordinary English was the hard part.** In six new conversations written after the language changes, all five models got every direct question right. They answered 76% of the more conversational questions correctly. One missed update was enough to make a later answer confidently out of date.

![An editable dialogue where Noor, Jin and Ana disagree about whom Zoë trusts](viewer/preview.png)

## Try it

Open **Three speakers disagree**. Noor and Jin say Zoë trusts Émile. Ana says Zoë trusts Søren. The model reports **Conflict**. Enter the following sentence and ask the question again.

> Ana: I retract my claim about who Zoë trusts.

The answer changes to **Émile**. Now ask “What does Zoë do for work?” and “Where does Zoë live?” Inspect each transcript line to see which words the model treated as speaker, person, relationship and value. Lines marked **Skipped** do not update the grid.

Each speaker has one current report per person and relationship. A speaker can replace or withdraw their own report. Any disagreement among remaining reports means Conflict, even if seven speakers agree and one dissents. No reports means Unknown. This rule defines the task. We do not assume a majority knows the truth.

## How much English does it understand?

We trained a small text network on generated English and separately trained a cellular memory rule. The sentence model has to find the roles and classify an utterance before it can reach the grid. The lab sends ordinary text through both components, with no answer labels at inference.

| Evaluation | What it measures | Correct |
| --- | --- | ---: |
| Generated sentences with unseen names | Exact extraction of the entire turn | 12,000/12,000 |
| Direct English in six fresh dialogues | Answering live questions | 75/75 |
| Conversational English in the same evaluation | Answering live questions | 57/75 |
| All six fresh dialogues | Answering live questions | 132/150 |
| Complete fresh sessions | Every answer correct | 17/30 |

There are 30 distinct fresh questions in six dialogues. The same cases run on five training seeds. The individual models scored 26 or 27 out of 30. Direct English gave 15 perfect sessions out of 15. Conversational English gave only two out of 15. The conversation groups also differ in content. This small test cannot isolate the effect of phrasing alone.

**A real failure.** Beth first reports that Miki follows Anders. Later she says “Miki follows Iván these days.” Every model rejected the update. When asked whom Miki follows, all five still answered Anders. In a second case the system declined “Who has Anders put his trust in?” because the pronoun rule could not identify a single referent. See the [fresh test](fresh/dialogues.txt) and [turn-by-turn predictions](fresh/predictions.csv).

**What changed during development.** An earlier [handwritten check](fieldtest/README.md) found three unintended writes, including two models storing a conditional claim. We added explicit checks for conditionals and unassigned value words, plus a narrow pronoun rule when only one person is registered. Replaying that same check gave zero observed unintended writes. Core accuracy remained 179/180. Harder questions improved from 56/120 to 75/120. All 30 attempts on one unfamiliar paraphrase dialogue still failed. Those are development results. The six fresh dialogues above were written after these changes.

**Why the generated score is so much higher.** All unknown name tokens share one embedding. The system copies their spellings into a registry. Of 2,400 generated test sentences, 1,802 have an encoded word pattern already present in training or validation, despite zero exact sentence overlaps. These examples test substitution and recombination within a familiar language. See the [split audit](results/audit.json).

## What the grid can remember

The six relationships are favourite colour, location, occupation, trusts, helps and follows. The first three accept four values apiece. The last three point to another registered name, including a potential self-reference. [Version 1.4](https://neuralautomata.com/experiments/recall-nca-one-four/) had two fixed speakers, 16 fixed names and four relationships. The inputs and representation have changed, so this is not a controlled accuracy comparison between versions.

| Experiment | Result across five seeds |
| --- | --- |
| [Three, four, six or eight speakers](results/sources.csv) | 1,680/1,680 questions correct through agreement, lone dissent, asides, withdrawal and missing reports |
| [All 96 fields](results/integrated.csv) | Correct before and after a correction, a separate transplant, patch recovery, 128 live questions and reuse of a name slot |
| [Repeated live reads](results/retrieval.csv) | 10,240/10,240 correct across four 512-question schedules, zero maximum measured bank drift from the silent shadow |
| [Registration with 16 slots](results/capacity.csv) | All admitted names correct, excess writes explicitly refused, no false matches on those names |
| [Explicitly widened Python model](results/capacity.csv) | All 64 colours correct in each seed at 64 slots, at about 10.9 times the memory cost |

Questions about unknown people consume no slots. The browser has room for **16 people and eight speakers** in separate registries. Person-valued objects also consume person slots. A ninth speaker or seventeenth person cannot silently overwrite an existing entry. In **People & facts**, replace a name and inspect every remaining field. The reuse operation drains in-flight updates and clears the old identity both as a subject and as an object in every cell. We also tested that no stale value returned after a save, reload and 128 quiet ticks.

## Can one cell change the other fifteen?

Choose **Sixteen people**, then **Memory edits**. Will starts with red. Set the donor value to green and apply a full-strength edit at the input corner. Compare the immediate probe with one after 64 quiet ticks. Now invert the mask. The answer switches in the opposite direction.

The Python study transplanted an actual donor field between histories whose names were allocated in reverse order. The browser constructs the chosen donor value directly. Both are operator-guided changes to a known location in memory.

| Edited cells | Immediate complete edits | After 64 quiet ticks |
| --- | ---: | ---: |
| None | 0/80 | 0/80 |
| Reader alone | 0/80 | 0/80 |
| Input alone | 0/80 | 80/80 |
| All except input | 80/80 | 0/80 |
| Entire grid | 80/80 | 80/80 |

Each row and delay covers 16 targets × five seeds. Success means that one target adopted the donor value and all 95 other fields retained their answers. All 7,600 bystander checks per condition passed, including where the target failed to switch. The histories reuse the same board. [Full edit results](results/edits.csv)

**Why this happens.** A silent cell keeps 80% of its own memory and mixes in 20% from the north and west. The input corner has no upstream neighbour. The longer the wait, the more its contents influence the reader. Directed copying explains the reversal. The model never chooses on its own which facts to transplant.

**Recovery also depends on timing.** A reader erased once returned the right answer immediately in all five models, because seven steps elapsed during the probe. Holding that reader at zero prevented recovery. With only the input left intact, no immediate answers were correct and all five were correct after 64 quiet ticks. Erasing everything left no information to recover. The [damage sweep](results/damage.csv) compares one-time erasure, permanent clamping and disabled exchange.

### Reproducing the original idea on frozen 1.3 models

The historical experiment independently recovered all ten mask-by-delay results on both original seed-one models. Their input-only edits went from 0/192 to 192/192. Inverting the mask reversed those counts. All 2,880 bystander answers per condition stayed correct. We kept these original weights and results separate from 1.5.

![Measured first 40 ticks of the two frozen 1.3 models, with the input edit gaining influence as the inverse edit loses it](reference/switch.svg)

The [frozen study](reference/README.md) includes reverse routing, projection checks, strength sweeps, damage tests and the repeated-query failure. Standard 1.3 gave 27.81% accuracy on its 128-query live cycle and 100% with temporary branches.

## What was learned and what was designed

* **Text.** A 12,874-parameter network uses seven-token windows and max pooling. It assigns speaker, subject and value roles and predicts a relationship and speech act. It recognises reports, withdrawals, tentative remarks and questions. The vocabulary, tokenisation, speaker framing, validation and limited single-person pronoun handling are engineered.
* **Identity.** Case and apostrophe variants share a spelling after Unicode NFC normalisation and lowercasing. Accents are retained. “Cléo” and “Cleo” are distinct. The registry maps strings to free orthogonal slots in arrival order. It stores no facts or pointers into the transcript. Names must fit a single token, cannot be reserved vocabulary and are limited to 32 characters.
* **Memory.** Each cell has an address for every person, relationship and speaker. A shared learned controller sets the write and erase strengths. With incoming object vector v and the mixed addressed row P, its update is `P + w v − e P`. No object arrives for a withdrawal or question. The five controllers reached zero erase for queries and zero write and erase for asides. The training loss explicitly supervises the source records.
* **Readout.** For each candidate, add evidence across speakers and clip to one. A learned shared scorer assigns individual scores. A second head uses total support to score Unknown and Conflict. The memory controller and reader have 154 trainable parameters together. The saturation rule, bank structure, propagation direction and six-hop route are designed. The 4 × 4 grid has identical pulses at equal distances. The intact computation could also run as seven stages.
* **Language boundaries.** Each line should contain a single short sentence with one fact or question. Automatic aliases, conflicting credibility, unrestricted prose, arbitrary new predicates and general conversation history are outside this experiment. A skipped line can leave a confident old answer. The scores are uncalibrated.

[Rebuild and verify](REPRODUCE.md) · [Inspect the live Python session](recall.py) · [Open the browser lab](viewer/Recall%20NCA%201.5.html)
