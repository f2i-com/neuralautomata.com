# Reproducing the two-grid colour pilot

All 32 supplied checkpoints reproduced their saved probabilities exactly on this workstation. The unmodified Recall replay also returned all 20 lines of `results.txt` and passed its finite-difference gradient checks. Independent training reproduced 15 of the 20 main checkpoints exactly. The other five three-rule runs differed by at most five correct answers out of 240.

## Scope and provenance

The 42 files in [original](original/) are byte-for-byte copies from the supplied `Recall-Two-Grid-Pilot.zip`, SHA-256 `2df87e93ba1547b854e0d29dfd12ef40b2983ffc9326e2793c40500e23b01a22`. They include the [source README](original/README.md), [recorded counts](original/replay/results.txt), [Recall store](original/replay/grid.mjs) and [licence](original/replay/LICENSE). Keep that directory unchanged. Each training invocation creates an unused sibling directory for weights, losses and timing.

The 16×16 Recall store uses explicit labels, revision numbers, payload replication, competitive prototypes and programmed sleep. The replay corrects one fact, sleeps, serialises, restores and reads both facts before choosing a question. The resulting rows exactly match direct input. A separate, trainable 4×4 processor predicts the colour. Its gradients never enter the store. The pilot measures the processor given intact facts, so its accuracy cannot establish a benefit of persistent storage.

## Run locally

From this directory use Python 3.10 or newer, NumPy and Node.js 22 or newer. Use standard Python with assertions enabled. The audit runs the original verifier in a child process and checks all weight dimensions through the original forward pass. It compares saved probabilities at absolute tolerance 0.0001, with zero relative tolerance, and requires the same counts for train, test, different colours, disconnected cells and equal rule weights.

```powershell
python -B audit.py
python -B retrain.py repeat --workers 4
python -B retrain.py repeat-early --early --workers 4
python -B audit.py --retrained repeat --early repeat-early --output repeat-audit.json
```

Choose new output names on subsequent runs. Python 3.11.6 and Node.js 24.19.0 were used here. [audit.json](audit.json) contains all measurements with NumPy 2.4.3. [pinned-audit.json](pinned-audit.json) uses NumPy 2.3.5, the version given in the pilot. The two runs have separate [current](retrained/runs.json) and [pinned](pinned/runs.json) main training records and [current](early/runs.json) and [pinned](pinned-early/runs.json) early records. Job durations include subprocess startup under concurrent CPU load.

## Main comparison

The two networks use either 1 rule × 22 channels (2,750 parameters) or 3 rules × 12 channels (2,817 parameters). They share the data, sampler seed, 2,400 Adam steps, 24 examples per step, 15 ticks and training schedule. Width, operations and random initial weights differ. There are 720 training and 240 held-out questions. The held-out condition is that the sum of zero-based name and colour indices is divisible by four. Each of the 120 contexts is queried for both names.

All counts in this table come from the independent rerun of the archived forward pass or fresh training. The retraining column for one rule equals the archived column on every seed. The last two columns count archived successes on **all four** questions in each of 48 groups. Each group has one ordered pair of names and two distinct colours tested in both assignments.

| Seed | One rule /240 | Three rules /240 | Three retrained /240 | One all four /48 | Three all four /48 |
|---:|---:|---:|---:|---:|---:|
| 1 | 175 | 225 | 220 | 8 | 37 |
| 2 | 155 | 155 | 155 | 0 | 1 |
| 3 | 168 | 156 | 156 | 4 | 5 |
| 4 | 164 | 200 | 200 | 4 | 28 |
| 5 | 60 | 218 | 213 | 0 | 30 |
| 6 | 222 | 218 | 218 | 36 | 33 |
| 7 | 192 | 145 | 144 | 23 | 0 |
| 8 | 168 | 160 | 158 | 5 | 3 |
| 9 | 149 | 188 | 192 | 2 | 9 |
| 10 | 218 | 161 | 161 | 30 | 1 |

| Measurement, mean across seeds unless stated | One rule | Three rules |
|---|---:|---:|
| Archived training accuracy | 75.17% | 82.97% |
| Archived test accuracy | 69.63% | 76.08% |
| Fresh training, test accuracy | 69.63% | 75.71% |
| Archived test sample SD, percentage points | 18.76 | 12.80 |
| Distinct colours, 192 questions | 64.11% | 70.21% |
| Both questions right, 96 distinct-colour contexts | 35.52% | 42.81% |
| Both questions right under both assignments, 48 groups | 23.33% | 30.63% |
| Changing the queried name changes the decision, 96 contexts | 38.44% | 45.21% |
| Will and Bill, 16 questions, all colours distinct within each pair | 56.88% | 69.38% |
| Blank all three name tokens | 56.50% | 59.67% |
| Add four blank ticks before asking | 48.88% | 47.67% |
| Put “likes” before the name in both facts and the question | 57.29% | 58.00% |
| Replace learned rule weights with a uniform mixture | 69.63% | 54.08% |
| Blank both facts, or block all neighbours | 25.00% | 25.00% |

The three-rule advantage of 6.46 percentage points rests heavily on one collapse. It wins four matched seeds, loses five, and ties once. Omitting seed 5 changes the difference to −0.14 points. This is a sensitivity check and the reported headline includes seed 5. Enumerating all 1,024 sign assignments of the paired seed differences gives a two-sided fraction of 0.508 at least as extreme as observed under sign exchangeability. The seeds reuse the same cases. There is little evidence for a reliable gain from extra rules in this comparison.

## What varied with the seed

The supplied code changes initial weights and minibatch order together. To separate them, the rerun crossed two strong and weak initialisations with both original sampling streams for each architecture. The additional processes call the supplied `fit` with only the seed given to `init` overridden. Each cell below is a fresh score out of 240. In the supplementary `batchN` folders, the checkpoint filename uses sampler index N, the log filename uses the initialisation seed, and `runs.json` records both explicitly.

| Rules | Initialisation | Sampling seed 2005 | Sampling seed 2006 | Sampling seed 2001 | Sampling seed 2007 |
|---:|---:|---:|---:|---:|---:|
| 1 | 5 | 60 | 179 | — | — |
| 1 | 6 | 149 | 222 | — | — |
| 3 | 1 | — | — | 220 | 154 |
| 3 | 7 | — | — | 211 | 144 |

Changing only the batch order rescues the single-rule collapse. Changing only the initial weights also helps. Three-rule performance in these two selected cases tracks the sampling stream more strongly. These are post hoc probes on four seed pairs, so they cannot partition variance for the population.

The collapsed single-rule model also scores 25% on training examples. Its mean top probability is 26.64%, and changing the query never changes its decision. This points to failed optimisation. In contrast, the strongest three-rule run gets 711/720 training and 225/240 held-out questions correct and changes its choice in 82/96 distinct-colour contexts. Removing learned routing reduces that run to 151/240. Training and test share every word and a single template. The gaps and timing sensitivity leave room for template memorisation.

## Shortcuts and temporal reach

Choosing the last colour always gets 60% on the main split. The 48 queries with equal colours are automatic and the remaining 192 contribute exactly half. A query-blind system cannot exceed that score. The strict four-answer test reuses held-out cases because swapping colours preserves the split. It exposes fragile binding without supplying new independent evidence. The changed order and extra delay are out-of-distribution interventions. Neither introduces new vocabulary.

The early four-blank pilot has a stronger geometric limitation. The query name enters at tick 7, and the bottom-right cell is read at tick 12. Five neighbour transfers are possible. Six are required on a 4×4 orthogonal grid. Every one of the six archived models gives identical probabilities for the two queries and always selects one of the supplied colours. The early split has 25% same-colour queries, making 62.5% its exact query-blind ceiling. Matching this score does not establish that a particular model always picked the last colour.

Seven blanks permit eight transfers. The early seven-blank models get 71–105 (one rule) or 75–78 (three rules) of 144 distinct-colour questions correct. Both early experiments used 750 updates on the same split holding out name pairs. The later experiment changes the split and update count together. Their scores cannot isolate a storage advantage.

The two local NumPy versions yielded byte-identical checkpoint files on all 36 runs, including the four seed interventions. Across all three experiments, 24/32 freshly trained checkpoints match the archived JSON values exactly, including weights and predictions. The remainder are all three-rule runs. Pinning the NumPy version alone did not recover those trajectories. The precise source of the numerical divergence is unresolved.
