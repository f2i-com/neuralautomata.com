# When a changing memory looks like disagreement

**Both sources can agree while a frozen reader says Conflict.** In the input-corner transplant the 1.4 reader changed from Maya to Conflict to Bill on all five checkpoints. The two source projections stayed equal throughout. The 1.6 diagnostic reports agreement separately from whether the memory is still changing.

[Open the 1.6 lab](../viewer/Recall%20NCA%201.6.html) · [Frozen replay](reference.csv) · [New comparison](summary.csv) · [Test trajectories](trajectory_scores.csv)

![Both source banks agree while the frozen reader peaks at Conflict after a 21-tick wait. The transition head flags a changing memory.](timeline.svg)

## Try the comparison

In the transplant experiment, start with seed 1, both sources, input only, full strength and 20% mixing. Compare waits 0, 21 and 64. Each probe starts from the indicated wait and takes seven more ticks. At a wait of 21 the read occurs at tick 28.

Each bank then contains **0.500533 Maya and 0.499467 Bill**. These are memory coefficients. The frozen classifier assigns **77.66% probability to Conflict**. The separate diagnostic reports Confirmed and Unsettled. Here Confirmed means that the sources agree on the same evidence. It does not imply that a unique name can already be recovered.

Compare the stationary clone and the true disagreement. The clone holds the same mixture in every cell, so there is no movement to come. A genuine disagreement has one bank fully supporting Maya and the other fully supporting Bill. The combined object mass is nearly identical in all three cases.

### Frozen 1.4 replication

The [original checkpoint revision](https://github.com/f2i-com/neuralautomata.com/tree/ee8199fa2795a7047c01a5dff737f69f06783446/experiments/recall-nca-1.4) and five weight hashes are recorded in [provenance.json](provenance.json). The [NumPy implementation](frozen.py) uses the original 547 learned parameters, unit keys and update rule in float64. Two histories fill all 64 subject–relationship keys with two agreeing sources. They disagree with each other on every answer. Both receive 128 reports and six quiet ticks. The transplant changes just Will’s trust association from Maya to Bill. For a selected cell and source, with recipient matrix R, donor D and known unit key k, the operator applies

~~~text
R′ = R + α k [kᵀ(D − R)]
~~~

This requires access to the known target address and source. It is an engineered intervention. The recipient and donor snapshots are immutable.

| Frozen seed | Waits with Conflict as top answer | Peak at wait 21 |
| ---: | ---: | ---: |
| 1 | 18–25 | 77.66% |
| 2 | 12–33 | 99.36% |
| 3 | 13–31 | 98.77% |
| 4 | 14–30 | 98.21% |
| 5 | 16–27 | 89.36% |

Inverting the mask reversed the endpoints with the same conflict windows. Editing every cell gave Bill throughout. Leaving all cells alone gave Maya throughout. In these four both-source conditions, the five seeds and 65 waits gave 1,300 probes and **81,900/81,900 correct bystander answers**. All baseline answers passed before editing. These probes share a constructed pair of histories. They do not estimate a population-wide error rate.

The [complete trace](reference.csv) also includes A-only and B-only edits. Each single-source intervention was tested after 128 quiet ticks by withdrawing one speaker at a time on separate branches. All 120 [withdrawal controls](withdrawals.csv) exposed the expected surviving report. Known keys, immutable weights and zero-strength and self-donation checks guard the edit boundary. The largest [projection, timing or equal-bank discrepancy](checks.json) was below 3 × 10⁻¹⁵.

**Ordinary dialogue.** [Replaying the unedited conversation](ordinary.csv) yielded the original 99.71% Conflict for seed 1. Adding the eight distractions and withdrawing B gave Maya at 99.78%. Withdrawing only A gave Bill at 99.74%. Withdrawing both gave Unknown at 99.86%. Will’s other properties survived, and Bill still trusted Noor. In a separate report-by-report control, changing just A gave Conflict. Updating B to agree gave Bill.

**Mechanism.** The frozen question has zero erasure and a zero object, hence no net write. Seven ordinary quiet updates therefore give exactly the memory seen by a question. Explicit probes of four keys at waits 0, 12, 21, 25, 34 and 64 verified this reduction for each mask and checkpoint. The browser uses the orthogonal target projection directly. The other 63 projected keys retain their settled one-hot values and the browser scores each with the frozen reader.

Let f be the donor fraction at each distance j from the input. A full input edit starts at 1 there and 0 elsewhere. The input retains its value. Each other cell takes 80% of its previous value and 20% of the preceding distance’s previous value. This scalar recurrence reproduces the full-grid projection. At six hops the peak wait for seed 1 moved from 49 to 21 to 7 as exchange increased from 10% to 20% to 40%. Zero exchange produced no peak. The [depth and rate sweep](mechanism.csv) also tests three hops, fixed and recomputed read durations, inverse masks and edit strengths from 0.25 to 1.

### A question that a single snapshot cannot answer

At tick 28, the [matched clone](matched.csv) and moving grid have identical local evidence. All five current-only classifiers produce the same settling score for both. Every history-aware and upstream head distinguished them. Earlier, at tick 5, even four ticks of local history can be identical while the two futures differ. The [before-arrival check](before_arrival.csv) shows why the stronger detector uses a separate measurement from the input corner. This sensor has information the local reader does not have.

The browser preserves the old 22-value distribution. The new head is a separate diagnostic. It scores Confirmed, Conflict or Unknown, and independently scores Unsettled. A genuine dispute and movement can coexist. Neither output changes the grid or suppresses the old values. This experiment uses the frozen two-source 1.4 state, separate from the eight-speaker language model.

## How the comparison was trained

* The [trajectory manifest](manifest.csv) contains 270 training, 90 validation and 135 test histories in 15 conditions. All waits of a history stay together. Subject ranges are disjoint. Masks are unique, excluding the exact corner regression and its inverse. Test rates include 0.1, 0.2 and 0.4. The four underlying candidate components are assigned to valid object IDs. Other objects have zero evidence. The summary features are invariant to renaming. Some stable controls necessarily repeat the same reduced features. The held-out cases test geometry, strengths and trajectories, not new language.
* The [generator](trajectory.py) creates settled, disputed, missing, partially mixed, damaged and changing projections. Each component follows the exact linear mixing rule. Labels follow the intended source evidence. An agreed mixture is Confirmed. A persistent dispute stays Conflict as its projections move. The label does not choose a unique target name inside a mixture. The precise distribution of one-source edits in the separate corner fixture is outside this benchmark.
* Every wait 0–64 is scored seven ticks later. A disposable continuation defines the late reference 256 ticks after each score. We require its following 64 ticks to remain within the tolerance in maximum absolute error. An example is unsettled when any projection from its score through that continuation falls outside tolerance. The first stable tick is computed against the common final reference, with eight observations required. In the [sensitivity check](sensitivity.csv), 2,243 of 8,775 frames were unsettled at 0.01, compared with 2,645 at 0.001 and 1,860 at 0.05. None were censored. Future observations, intended reports and masks are available only to the evaluator.
* Current features are minimum and maximum source mass, total variation between normalised source projections, and the greatest mass outside a source’s largest component. History adds maximum changes from one and four ticks earlier. Upstream adds the maximum differences to the current input projection and the mean projection of the two immediate predecessors. The four change features use log(1 + 100d) / log(101), with distance capped at 1. The extra input measurement is nonlocal and assumes simultaneous access. The detector receives no clock, mask, future state, rate or transcript.
* The local heuristic thresholds source mass, between-source distance, within-source spread and recent change. Thresholds were chosen on validation only. The [learned heads](heads.json) have one shared 24-unit tanh layer, three evidence logits and one binary movement logit. AdamW uses 360 updates, batches of 256 and learning rate 0.026. Loss is evidence cross-entropy plus weighted binary cross-entropy for motion. Three weights, 0.25, 1 and 4, were compared for each feature set and seed. The highest mean of validation evidence and settling macro-F1 wins. [Training records](validation.csv) include settings and timing. Seed 0 was a development check. The original grid and old classifier stay frozen.

## Results and limits

Each test trajectory has 65 related probes. Each seed sees the same trajectories. Joint accuracy requires both the evidence and the movement label to be correct. The fixed 1.4 model has no movement output, so its comparison assumes every reading is stable.

| Method | Evidence macro-F1 | Motion macro-F1 | Joint accuracy | Whole trajectories correct |
| --- | ---: | ---: | ---: | ---: |
| Frozen 1.4 | 92.49% | 42.67% | 68.06% | 365/675 |
| Local threshold rule | 100% | 95.61% | 96.74% | 460/675 |
| Learned, current only | 100% | 82.40% | 87.42% | 456/675 |
| Learned, recent history | 100% | 96.43% | 97.30% | 443/675 |
| Learned, history and upstream | 100% | 99.43% | 99.56% | 542/675 |

The upstream head’s worst seed achieved 99.49% joint accuracy. It flagged 0.51% of stable frames as changing and missed 0.22% of changing frames. The frozen head reported Conflict on 29.21% of tests where both source banks held identical nonempty evidence. None of the new heads did so in this panel. True dispute recall was 97.70% for frozen and 100% for each new method. These synthetic evidence classes were also separable by a simple threshold. Accurate classification on these cases alone does not establish a general conflict detector.

**Coverage.** Treating an Unsettled flag as a reason to withhold confirmation leaves 74.12% coverage for the upstream model. Of those frames, 99.92% were stable with the correct evidence status. At the same 5,703 lowest movement scores for each method, the local heuristic reached 96.48%, history reached 99.99% and upstream reached 100%. Ties use a fixed random permutation. This metric concerns the evidence status, not an exact name for a mixture. All methods retained the correct old value on the pure stable confirmed subset. [Per-seed results and confusion matrices](metrics.csv) use truth rows and prediction columns in Confirmed, Conflict, Unknown order and then stable, unsettled order. [Raw scores](predictions.npz) are in test manifest order, then ascending wait.

**The advantage depends on access to the input.** An exploratory check after the main comparison used the larger of the input and immediate-neighbour distances. Simply comparing that number with 0.01 made zero errors on the same 8,775 movement labels. At 0.05 it made six. See [exploratory.csv](exploratory.csv). There is no evidence here that learning is necessary to exploit this architecture’s directed mixing.

**A clear failure.** On the [corner stress tests](stress.csv) with positive mixing, the upstream detector made 5,808/5,850 correct movement decisions. With zero mixing, it incorrectly flagged every one of 1,950 static cases. It sees different ends of the grid and has learned to expect motion. It cannot observe that exchange was switched off. Weak source-only differences can also be missed. The seed-one main fixture actually settles at wait 55. The detector first calls it stable at wait 56.

**Damage.** We tested 278 cell masks with either source or both erased once, held at zero, or erased with exchange disabled. Each mask has two balanced 64-key boards with the surviving single speaker reversed. Erasing just A at the input left 400/640 correct after 64 quiet ticks across five seeds, losing all 160 original disputes. Erasing both left only 160/640, the originally empty answers. A one-time erasure of the reader recovered all 640. Clamping both reader banks retained just the 160 empty answers. [Damage counts](damage.csv) and [gain traces](damage.npz) distinguish question-time copying from silent recovery. The sweep uses output permutation symmetry. Direct 64-key replay on two boards verified the named one-time controls for seed 1 with zero count discrepancy.

**Cost.** The 1.4 reference uses 160 KiB of float32 slow matrices and 5,632 bytes of pulse state. The new heads use 220, 268 or 316 learned parameters. Four additional samples for one two-bank query cost 640 bytes at float32, and two upstream projections cost 320 temporary bytes. This study evaluates a selected key. Recording four earlier samples for every key would cost 40 KiB at the reader. [Recorded CPU latency](timing.csv) measures the NumPy head only, excluding features and grid simulation.

## Reproduce

From this directory use Python 3.11, NumPy, CPU PyTorch for training and Node.js for browser parity. No network or external checkpoint directory is needed. The commands replace their generated reports. The CPU fit uses one thread. The frozen archive contains tensors from all five original main models.

~~~sh
python -B reference.py
python -B damage.py
python -B train.py
python -B export.py
python -B verify.py
python -B analysis.py
python -B plot.py
~~~

To compare the supplied tensors against the original 1.4 study, run `python -B freeze.py --source ../../recall-nca-1.4` when that sibling project is available. Only an explicit `--write` replaces the archive.

The [browser comparison](verified.json) covers 115 configurations and 7,475 frames. All 22-way top answers, evidence labels and binary decisions matched. The maximum probability error was below 0.000003. The maximum projection error was below 0.000000000000005. No near-ties occurred on the old top scores. After regenerating the engine, run `python -B ../viewer/pack.py` to refresh the standalone HTML.
