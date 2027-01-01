# Can agreement look like disagreement?

Eight speakers report the same value. Replacing it in the input cell sends a wave toward the reader. Each speaker's row briefly holds part of the old value and part of the new one. Summing eight copies saturates both columns, making the output look like a dispute. The opposite problem occurs after damage. Multiple faint reports can add up to genuine disagreement.

This 1.7 experiment keeps the five 1.5 memory checkpoints frozen. **Keep sum and clip as the default.** Both alternatives remove false conflicts on simultaneous changes. Both also hide real disputes for longer. All three remain available in the viewer.

## Historical checks

Each reader matched all 1,680 source outcomes, including 60 cases of seven against one, and all 800 expected transplant outcomes. The latter include masks where the donor should fail to transfer. Each probe below uses a fresh query after the indicated wait. The query adds seven ticks.

| Probe | Sum and clip | Maximum | Scaled maximum |
|---|---:|---:|---:|
| False Conflict during joint update, 2,600 probes | 1,004 | 0 | 0 |
| Missed Conflict with unequal damage, 2,275 probes | 402 | 665 | 665 |
| First stable wait after downstream loss, eight agree | 9 | 25 | 9 |
| First stable wait after downstream loss, seven against one | 19 | 25 | 9 |
| First stable wait after loss of seven dissenting rows | 8 | 19 | 19 |

Each reader also got all 463,125 unrelated fields right across the first two tests. The speaker rows, probabilities, query clocks and collateral counts are in [fixtures.csv](results/fixtures.csv). At wait 12 of seed 1, one intact speaker supports Maya at 1.0. Seven rows each support Bill at about 0.1631. Conflict scores 99.79% under summation and 1.39% under scaled maximum.

Maximum takes the strongest report per candidate. Scaled maximum multiplies it by the greater of one and total row mass capped at one divided by the heaviest row mass. An empty field gets gain one. One intact source pins gain at one even when many weak voices contradict it. All readers clip to one and run the original 30-way head. The alternative projections change no grid state.

## Fresh paired test

The [decision rule](PLAN.md) uses 120 base histories across six relations and four source counts, with five histories in each group. Ninety histories allow real dissent. Test histories have fresh names and randomized source order, patch, residual strength and delay. Each history's related branches stay together. Development, validation and test use separate manifests. No historical Will/Maya/Bill fixture was reused as a test history. Several simple controls necessarily give identical numeric tensors across histories.

| Reader | False Conflict | True dispute recall | Stable accuracy | Wait to sustained conflict |
|---|---:|---:|---:|---:|
| Sum and clip | 44.15% | 84.65% | 100% | 9.98 |
| Maximum | 0% | 79.17% | 100% | 13.54 |
| Scaled maximum | 0% | 82.44% | 100% | 11.41 |

Coverage was 100%. The 95% paired interval for scaled maximum minus summation was −49.85 to −38.40 percentage points on false Conflict, **−3.23 to −1.17 points on true recall** and +0.80 to +2.09 ticks on wait. All unequal-damage histories recovered by wait 64. The lowest true recall across checkpoints was 84.50% for summation, 78.96% for maximum and 82.24% for scaled maximum. The weakest relation/count groups scored 74.71%, 74.71% and 77.78%, respectively. See [full results](results/heldout.json) for every group, seed and paired interval.

Rates average each history's applicable branches before averaging histories and seeds. For the primary contrast we count spurious disputes during simultaneous changes and missed disputes after asymmetric damage. Stable controls include agreement, ordinary corrections, dissent, retraction and empty fields. There are 1,560 trajectories × 65 waits = 101,400 frames per checkpoint. The 2,000 paired bootstrap samples draw whole histories. Frames, branches and seeds are correlated. These synthetic interventions measure the specified situations only.

A separate audit played the controls as direct records and simple English through both the frozen and 1.7 parsers. Across checkpoints each handled 7,950 writes and 3,000 questions with zero rejected writes, wrong roles, divergent grids, misread questions or wrong answers. The damage tests use a vectorized isolated field matching the synchronous local rule. The text audit checks the settled controls before interventions. It cannot establish performance on open conversation.

## Is the memory still changing?

A second experiment trains a small shared row encoder with mean and max reductions and separate evidence and motion heads. It predicts whether the current reader will change relative to a late reference, even before a wave arrives. A disposable silent future supplies labels only. Each frame uses its own +256 reference and +320 horizon. We require the last 65 ticks to be within 0.01 of that reference and record the first sustained wait. No branch was censored. Sensitivity checks at 0.001 and 0.05 are in the results.

| Observation | Evidence macro-F1 | Motion macro-F1 |
|---|---:|---:|
| Validation-tuned difference and motion thresholds | 0.876 | 0.959 |
| Current rows | 0.642 | 0.902 |
| Current rows plus change since four ticks ago | 0.642 | 0.982 |
| Also see the input cell | 0.642 | 0.993 |

The best **learned** validation model uses input-cell observations and loss weight one. It has 260 float32 parameters (1,040 bytes). It missed 639 of 39,278 moving frames. Its evidence head labelled all 9,750 Unknown frames as Confirmed. Erasing an entire reported field leaves the same all-zero observation as withdrawing everything. The heuristic handled empty reports better. The viewer shows the learned diagnostic separately and it never overrides an answer. A clone filled with the mixed reader rows at tick 28 has the same instantaneous evidence as the moving original and a different future.

Training uses Adam at 0.01, six passes, batch size 512, naturally occurring class counts and 1,194 optimizer steps per model. Evidence cross-entropy and binary motion loss use relative weights 0.25, 1 or 4. Validation selects by mean macro-F1 over both heads. This is an exploratory test of auxiliary predictions on synthetic two-value fields. It does not train the grid or use human conversation labels. The held-out manifest, labels and future states are unavailable to inference. The motion head relies on direct input access, which relaxes a strictly local readout constraint.

## Reproduce from the 1.7 directory

Use Python with NumPy and Node for checks. PyTorch on CPU is needed only for retraining. Commands write within `readers/`.

```sh
python -B -m readers.verify
python -B -m readers.fixtures
python -B -m readers.evaluate
python -B -m readers.histories
python -B -m readers.cost
```

To retrain, run `python -B -m readers.detector` first. It writes deterministic split manifests and the selected checkpoints, then `verify` rebuilds the self-contained JS. The checks cover 380 parity cases, 9,100 timeline frames including diagnostic labels and 4,160 independent observations of the mixing recurrence at depths 3 and 6. See [local latency measurements](results/cost.json) for median single-field time over five batches of 500, excluding grid ticks.

- [trajectories.csv](results/trajectories.csv) indexes the trajectory axis of [traces.npz](results/traces.npz). Join its ID to [test.json](results/test.json) for names, masks, strengths, delays and source order. [branches.csv](results/branches.csv) summarizes each branch by checkpoint and reader.
- The raw rows use eight source slots and the two populated candidate columns in old/new order. All remaining columns are zero. The head retains all 28 candidates. The probability tensor uses checkpoint, reader, trajectory, wait and output (old, new, Unknown, Conflict). Other zero-candidate probabilities remain in the softmax denominator.
- The predictions use 0–3 in that same order. Truth −1 means no unique endpoint was scored. Evidence uses Unknown, Confirmed, Conflict in order. Motion and delays use thresholds 0.001, 0.01, 0.05. Detector arrays store evidence then motion. All checks use a silent branch at wait + 7.
- `readers.pool.read(net, rows, mode, valid)` accepts an optional broadcastable speaker mask. `RecallReaders.run({mode:"partial",seed:1,speakers:8,k:7})[12]` returns the matching viewer frame. The viewer uses double precision. The frozen Session stores float32 cells.
