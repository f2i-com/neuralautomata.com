# Recall NCA 1.3 · Remembering the latest fact

[Run online](https://neuralautomata.com/experiments/recall-nca-one-three/) · [Standalone HTML](viewer/Recall%20NCA%201.3.html) · [How to use it](viewer/README.md) · [Reproduce](REPRODUCE.md) · [Independent audit](audited.csv) · [Model comparisons](challenge.csv) · [Published 1.2](https://neuralautomata.com/experiments/recall-nca-one-two/)

**Recall NCA 1.3 answered every question in the tested 16-person, 64-statement histories, including corrections.** Each of five seeds used at most four people and six statements per training example. A second schedule that practised resets also passed the tests with only slow memory left. The result is for one fixed language with 16 assigned identities, one relationship and four colours.

The main limitation was surprisingly simple. **Asking a question can change the answer to the next one.** The standard model dropped to 27.8% over 128 consecutive questions when it kept the query-induced state. Taking a temporary copy for each read preserved 100%, including sessions with 15 corrections. The lab and Python interface use read-only queries. The study below measures both modes.

![The same person before and after a correction, with processing and memory at the final tick](viewer/preview.png)

## Try the failure and the fix

Open **One correction**. Will likes red, Bill likes blue and Maya likes gold. Will then likes green. Click **Check everyone** to check the other two people too. Change the test to **Clear processing** with a six-tick wait. The standard seed-1 model reverts to red. Select **Reset-trained** to see it retrieve green at the same delay. Then disable communication or erase memory entirely.

Use **Edit text** for a custom history or try **48 facts**. Each repeat of the same name supplies its current colour. Fixing a fact changes neural state within the episode. No retraining happens during inference. The lab supports up to 48 statements, 16 people and 64 ticks of silence. Longer probes use Python. The two bundled models are both seed 1.

## What changed since 1.2?

Version 1.2 treated each bit of an identity independently. With three or more people, a single bit can group several people together, and the final average has limited information to untangle their histories. It scored about 48–53% when a third person was introduced without retraining. To separate a change in architecture from a change in training, this study also retrains the 1.2 unequal-code model on the variable-length task.

In 1.3 each 4×4 cell has a 16-component processing vector k, a 16×8 slow memory matrix M and a travelling message. The 16 people have fixed, dense, mutually orthogonal Walsh vectors with entries ±1/4. All words are injected only at the upper left. A name carries its vector and the shared “name” feature. Each colour and the verb has a distinct word feature and a zero identity vector. Only the lower-right cell supplies a prediction. There is no attention layer, external fact table or stored text search.

**What is designed.** The name vocabulary, orthogonal directions, word categories, matrix update, local connections, silent-tick behaviour and the four answer choices are given. Orthogonality makes this a form of associative memory with separate directions for separate identities. A change of basis can turn those directions into individual slots. Generalisation to unused names benefits directly from this structure. The experiment does not infer identity from spelling, discover a parser or learn that the names should have orthogonal representations.

**What is learned.** A shared two-layer controller learns when to replace the current name vector, what to write and how much existing information to remove. A linear layer converts the retrieved eight components into four scores. The principal model has 304 trained parameters. There is no programmed comparison for matching names, correction flag or branch that chooses the latest colour. The labels are used only for training and evaluation.

### One tick

A is the mean of the existing north and west neighbours. An input at tick t can cross at most one edge per subsequent tick. The input cell has no incoming links. Let u be the identity part of the arriving message and f its six word features. The source retains its full prior memory. Elsewhere, P below mixes 75% of the local memory and 25% of the neighbours’ previous memory.

~~~text
[u, f]  = local input + A previous_message
P       = 0.75 M + 0.25 A M                (P = M at the source)
z       = W2 tanh(W1 f)
[l,w,e] = sum(f) sigmoid(z[0:3])
v       = tanh(z[3:11])
M_next  = P + k (w v − e Pᵀ k)ᵀ
k_next  = k + l (u − k)
logits  = Wout Mᵀ k                        (at the lower-right cell)
~~~

The matrix update uses k **before** refreshing it. The subtraction can remove an old association in that direction before writing the new one. On a silent tick there is no local write or change of key. Messages and neighbour mixing still advance. This built-in persistence helps explain long waits. Six edges separate input and output. The independent checks found exactly zero change in reader scores when switching the query before those six hops, and a measurable effect once the sixth hop was possible.

## Results

Training histories contain one to four distinct people sampled from six, with zero to two colour changes. Will and Bill never occur together during training. Ten further names occur only at evaluation. All main comparisons used five seeds with the same 19,200 base examples per seed and condition. The 1.2 reference uses its original learning rate and more processing channels. The comparison matches examples and optimiser steps. Compute, state size and parameter count differ.

### Corrections and other people

The [independently generated tests](audit.py) use a separate label oracle. A complete history counts as correct only when every person is answered correctly. Rotations and queries reuse facts, so the counts do not represent independent draws from natural language.

| Test per seed | Standard | Reset-trained |
| --- | ---: | ---: |
| 1,728 questions covering the held-out pair plus each familiar third person | 100% | 100% |
| 1,728 questions on every triple drawn from four never-trained names | 100% | 100% |
| 432 full correction tracks, including unchanged bystanders | 432/432 | 432/432 |
| Every tested width, from 1 to 16 people | 100% | 100% |
| 64 statements with 16 people, 48 revisions, four untouched people | 100% | 100% |
| 96 silent ticks before asking, state intact | 100% | 100% |
| 96 silent ticks, processing and messages erased | 98.75% | 100% |
| All state erased, or communication blocked | 25% | 25% |

The triple tests enumerate all six fact orders and all 24 assignments of three distinct colours for each chosen set. For corrections there are 144 starting worlds and three possible first targets per world. At each of five prefixes the test asks about every person. The four edits change one person, then a bystander, revise the first person again and finally restore the original colour. Passing a track requires all 15 answers. Both schedules passed every track in every seed.

The 96-tick retention probe has 32 questions per seed. Standard seed 1 missed two after processing was cleared. Reset training inserts six extra silent ticks into half of each batch, then clears k and the travelling signals. It has no special reset token. [Standard counts](audited.json) · [Reset-trained counts](audited_retention.json).

### What supported the improvement?

A second [challenge suite](challenge.py) uses different sampled histories with four balanced colour rotations, including equal colours. Every history includes Will and Bill. These are question accuracies averaged across five runs. In the 64-statement column each model is tested on 64 histories × 16 people × 5 seeds, or 5,120 answers.

| Model | Three people | Six people, 12 revisions | 16 people, 48 revisions | Four people, 96 revisions |
| --- | ---: | ---: | ---: | ---: |
| Retrained 1.2 unequal codes | 60.05% | 33.68% | 28.91% | 29.92% |
| 1.3 without the removal term | 100% | 79.69% | 59.51% | 29.30% |
| 1.3 with nonorthogonal random directions | 97.76% | 91.49% | 77.27% | 90.55% |
| 1.3 without slow neighbour exchange | 100% | 100% | 100% | 100% |
| 1.3 standard | 100% | 100% | 100% | 100% |
| 1.3 reset-trained | 100% | 100% | 100% | 100% |

The standard and reset-trained models also got every answer right when the same old fact was repeated 16 times before one final correction. The additive control scored 36.56% across all four people. Repetition alone cannot explain the latest-value result.

**Warning about spatial interpretation.** All communication cuts give 25%, yet a model trained without slow neighbour exchange still passed the ordinary histories. The word relay is enough to let each cell learn a similar memory at a different delay. These experiments do not prove that the task needs a two-dimensional grid.

**What neighbouring memories can do.** In 96 six-person histories per seed, the test cleared every processing vector and in-flight message after six silent ticks, then destroyed the reader’s slow memory too. The standard model recovered 99.24% and the reset-trained model 100% of 2,880 answers each. Turning off memory exchange throughout the same test dropped both to 25%. The separately trained isolated model also scored 25% after this damage. Upstream cells can restore information to the reader. Redundant copies may explain this recovery. [Raw comparisons](challenge_seeds.csv).

## Repeated questions exposed a separate failure

The [continuous test](dialogue.py) holds one grid open over 128 questions with no resets between them. Each task uses four people, two identity sets and four balanced colour rotations per set and seed. The same questions are evaluated on live state and on temporary copies. Continuing state advances nine ticks either way. There are 15 revisions in the final task, one before each group of eight questions after the first group.

| Training schedule | Same person 128 times | Cycle among four | Cycle with corrections |
| --- | ---: | ---: | ---: |
| [Standard](dialogue.csv) | 25.59% | 27.81% | 36.68% |
| [Reset-trained](dialogue_retention.csv) | 25.59% | 27.34% | 36.13% |
| [Repeated-question training](dialogue_rehearsal.csv) | 65.98% | 100% | 100% |
| [Repeated questions with hard sigmoid](dialogue_clipped.csv) | 79.45% | 100% | 100% |
| [Plus a cost on memory changes](dialogue_sparse.csv) | 84.69% | 99.69% | 100% |
| [Higher cost and twice as many updates](dialogue_extended.csv) | 86.80% | 92.34% | 96.17% |
| Read-only queries, standard or reset-trained | 100% | 100% | 100% |

These are cumulative accuracies. Standard training always ended in a question, so there was no reward for leaving memory usable afterwards. At a name token, the standard removal gate opens to about 0.995 in four of five seeds. The old key can still point to the last person asked about. In the repeated-question runs that gate fell below 0.007 across all seeds. This is consistent with the large improvement, although new writes can still distort state. [Learned gates](gates.csv).

The strongest write penalty improved repeated queries on one person but reduced accuracy elsewhere. On old-majority corrections its score was 90.16%. These exploratory follow-ups were chosen after seeing the failure. [Follow-up results](followup.csv).

For reliable use, [stream.py](stream.py) answers on a temporary state and keeps the permanent grid advancing in silence during the read. It stores no history or labels. This is a designed read-only interface. The unprotected rule still has a destructive-read problem.

## Scope

This establishes bounded variable-length recall and latest-fact corrections in the tested grammar. The memory uses a fixed number of channels. There is no evidence here of unlimited capacity, arbitrary new identities, unstructured conversation, multiple relationships or retrieval of facts after clearing the full state. Accuracy is for named tests, with no confidence calibration claim. The strongest next stress test is to introduce a second relationship per person and hold out complete person–relationship combinations.

[Training and replication](REPRODUCE.md) · [Run budgets](budgets.csv) · [Viewer guide](viewer/README.md)
