# Recall 1.7 combined memory check

One scripted conversation tests whether several successful operations still work when used together. Each of five checkpoints runs the complete sequence and six controls. Every arm has eight speakers, sixteen active people and six fields. Every initial field contains **eight independent speaker rows**. The opening 768 English statements, the corrections, the dispute, the withdrawals and the live questions pass through the 1.7 language path.

## What happened

All three readers returned the intended answers on all 3,840 settled board probes, 640 live questions and 61,750 collateral probes in the complete sequence across five checkpoints. The differences appeared during the two transitions.

| Complete sequence across five checkpoints | Sum and clip | Maximum | Scaled maximum |
|---|---:|---:|---:|
| False Conflict during an agreeing edit, out of 325 | 175 | 0 | 0 |
| Missed genuine Conflict after selective damage, out of 325 | 40 | 95 | 95 |
| First sustained recovery wait, all five checkpoints | 8 | 19 | 19 |
| Errors on other fields during the waves | 0 | 0 | 0 |

Summation briefly reads agreement as conflict during waits 8–42. It later recovers the real dispute eleven ticks earlier because it can add the faint evidence of seven damaged rows. The auxiliary detector calls the first wave Confirmed and the second Conflict throughout this particular script. It flags future change on 275 of 325 observations of each wave. The detector never chooses the answer. Its empty-field limitation is covered in the [reader study](readers/README.md).

Across all 35 sessions each reader passed 26,880 settled field checks, 3,840 live questions and 432,250 collateral checks during transitions. Each of the 215,040 settled source predictions also matched the scripted ledger. The six controls repeat much of the same episode. These counts measure regression coverage. They do not establish conversational generalization or represent independent trials.

## Sequence

1. Allocate the people through colour statements. Fill jobs, cities and three relationship fields. Track the intended value separately for every speaker and field.
2. Have each speaker correct Anton's city from Sydney to Darwin. On the final correction tick, transplant all eight input-cell rows for whom Léonie follows. A second session registered the people and speakers in reverse order and recorded Célia. The recipient initially recorded Akari. No clock ticks occur between the eight projections.
3. Observe 65 waits. The old and new values can mix without a disagreement. The exact changeover time has no imposed target.
4. Have the last seven speakers assert the opposing value. Confirm the dispute. Clear only those seven rows in the fifteen downstream cells, retaining every report at the input cell. Observe another 65 waits, then explicitly withdraw those seven reports.
5. Ask 128 English questions on the live grid. The first 96 visit every key exactly once.
6. Retire Jolene, clear references to her and reuse her slot for Tomas. Probe his blank record and the rest of the board. Write one new colour report and probe again.

A fresh read costs seven ticks. A disposable branch supplies all 96 fields at a common clock. Live English questions on separate copies verify this equivalence at the beginning, middle and end of each wave. The paired sessions all finish at tick 1,845. The final disposable probe reads at tick 1,852. Ten stage snapshots include two transition onsets. Only the eight settled stages contribute to the settled scores. Both wave endpoints are also present in the traces.

## Controls

| Omitted operation | Matched substitute and observed check |
|---|---|
| Correction | Eight idle ticks preserve Sydney. |
| Transplant | Keep Akari and use Célia for the later dissent. The false-conflict wave disappears. |
| Detector | Skip all auxiliary inference. The stage grids and final memory are identical to the complete run. |
| Damage | Preserve every dissenting row. All readers report Conflict from wait zero. |
| Questions | Wait 896 ticks. The final bank, registry and clock match the live run. |
| Reuse | Preassign Tomas a fresh slot. Retain Jolene's record and the three incoming links to her. Move Tomas into the active set without reusing an address. |

To isolate the effect of reuse, all arms have the same 17-slot capacity and 16 active people. In the ordinary arms Tomas occupies slot 15, generation 1. In the preallocated control he occupies slot 16, generation 0. Generation numbers are evaluation metadata. They do not feed the readers.

## Reproduce

Run `python -B combined.py` from the 1.7 directory with NumPy and the included models. Files are written under `results/`.

- [Summary](results/combined.json) and [sessions](results/combined-sessions.csv) report counts, waits, source order and the common clock. Recovery is the earliest wait that remains correct through wait 64. A value of 65 would indicate censoring.
- [Stages](results/combined-stages.csv) index [all board projections](results/combined-keys.npz). Load with `numpy.load(..., allow_pickle=False)`. The archive uses stage order, then active people and the six fields in `REL` order. `answers` adds a reader axis after stage in sum, max, scaled order. `source_truth` and `source_top` add a final eight-speaker axis. `slots`, `people` and `generations` map active people to identities.
- [Wave traces](results/combined-traces.csv) list each source's intended report, observed top prediction and Akari/Célia support. Each probability list is in Akari, Célia, Unknown, Conflict order with the remaining candidates still included in the denominator. The errors columns identify every collateral mismatch. The intended donor value is logged during the moving edit for reference.
- [Live questions](results/combined-live.csv) preserve each English prompt, clock, expected response and all three readouts.
