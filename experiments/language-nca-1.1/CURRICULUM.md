# Does training on smaller grids help?

**Starting small saved 46.0% of forward cell updates at the same number of optimiser steps.** All twelve runs finished with 12,288/12,288 correct southeast channel patterns on a shared 4 × 4 test. The progressive schedule lowered squared error in all six matched comparisons. No schedule or auxiliary loss improved final exact recall.

| Training schedule | Auxiliary weight | Forward cell updates | First perfect 4 × 4 check | Mean squared distance | First successful edit gains |
|---|---:|---:|---:|---:|---|
| Direct | 0 | 13,271,040 | Step 50 | 0.005337 | 0.359, 0.315, 0.377 |
| Direct | 0.1 | 13,271,040 | Step 50 | 0.004476 | 0.332, 0.334, 0.331 |
| Progressive | 0 | 7,165,440 | Step 90 | 0.001896 | 0.388, 0.320, 0.317 |
| Progressive | 0.1 | 7,165,440 | Step 90 | 0.002117 | 0.302, 0.406, 0.326 |

Each row covers training seeds 111, 211 and 311, in that order. Squared distance sums the 13 channel errors squared at the southeast corner, averaged over all commands and seeds. The extra loss helped on three of six paired runs by this measure. Three seeds give little precision about that effect.

## Experiment

The [replication script](eval/curriculum.py) uses the same four initial scalar parameters, paired training streams, Adam learning rate 0.025 and 320 steps of 96 three-command sequences in every condition. Each seed changes examples only. The direct schedule always trains on 4 × 4. The progressive schedule spends 80 steps at 1 × 1, 80 at 2 × 2 and 160 at 4 × 4 with shared parameters and continuous optimiser state. At 1 × 1 the input and output coincide. Only the larger grids require communication.

Each command on a side of length *s* runs 2*s* − 1 active ticks and two silent ticks. Every tick updates all cells. The counts include the silent forward updates and exclude backpropagation, evaluation and optimiser work. They measure computation in cell updates only. Elapsed time depends on hardware and overhead.

The primary training loss uses the southeast corner after both silent ticks. The optional term adds 0.1 times the spatial average of the same error, including the corner. At 1 × 1 this simply scales the loss by 1.1. The direct run with the auxiliary term and seed 111 exactly reproduced the [frozen parameters](weights/cells.json). The experiment left those parameters unchanged.

## Retention and sensitivity

All development checks use the same 96 streams from seed 112 at 4 × 4 every ten steps. Direct training reached its first perfect check after 2,073,600 cell updates. Progressive training did so after 126,720 while still training at 2 × 2. Later checks sometimes dipped below perfect. Across runs the first check followed by uninterrupted perfect checks ranged from step 50 to 290.

The final test uses 4,096 fresh streams from seed 111410. Each has three commands with the [original distribution](CELLS.md) of weak impulses, valid writes, rewrites and erasures. Exact recall requires every channel thresholded above 0.5 to match the target pattern. All runs also passed the last command of all 4,096 streams. This tests one active plane over short delays. Retention across unrelated addresses follows from isolating those planes.

A separate overwrite sweep starts with a full-strength claim. A different claim then arrives at gain 0 to 1 in increments of 0.001. Every run retained the old claim at all 301 weak settings through 0.30 and accepted the new claim at all 351 valid settings from 0.65. The first successful edit varied in the gap, where the task specifies no correct answer. The [results](results/curriculum.json) record all training curves, final parameters, thresholds and every tenth sweep sample.

Run `python -B -m eval.curriculum` in this directory with PyTorch and NumPy installed to regenerate the results on CPU.
