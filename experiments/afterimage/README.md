# Afterimage

Can a cellular automaton restore a lost image when it no longer receives input? We make the distinction explicit by running two copies of the same 64 × 64 grid. The left copy receives no further input. The right copy overwrites one eighth of the visible grid with original values after each step. Replay is a positive control. Full agreement after eight steps is guaranteed by construction.

Each visible sign is +1 for foreground, −1 for background or 0 for an unknown site. Each cell initially has four hidden signs copied from adjacent cells. At every synchronous update, a cell stores its neighbours' old signs. It reads back the signs those neighbours stored for it on the previous step. Missing neighbours at the outer boundary contribute zero.

Three values feed a 3 → 16 → 1 ReLU network on both grids. These are the visible sign, the sum of the returning copies and the sum of the four neighbouring visible signs. We threshold the output at ±0.5. The teacher uses the sign of the first nonzero input in that order, or zero for an unresolved tie. Training enumerates all 243 possible triples. The checkpoint reproduces the teacher on every one of them. There is no held-out rule discovery claim. The experiment measures how much the explicit memory channels help on three shapes.

## Reproduce

From this directory, run `node test.mjs`. The test compares ZIPP WebAssembly and CPU JavaScript, checks the full truth table, and recomputes [the CSV](measurements.csv). To regenerate the checkpoint run `python train.py` with PyTorch installed. The original used CPU PyTorch 2.11 and seed 41. Use `node test.mjs --record` to update the measurements after an intentional change.

The score is the intersection divided by the union of original and predicted positive pixels. Display colours play no role. Each trial starts from a fresh grid. The replay mask takes cells where (x + 3y) mod 8 equals the step index mod 8, starting at step zero.

* `scatter` independently removes a cell with probability 0.35. Seeds 1–10 produce paired masks for each shape.
* `disc` removes every cell within radius 14 of (42, 32).
* `visible` clears all visible signs and leaves hidden channels intact.
* `complete` clears both layers. Hidden signs are cleared at every damaged cell except in the visible-only trial.

`echoes` indicates whether neighbour copies are stored from initialisation onward. `held` records the damaged frame before updates. `cut` and `replay` give the scores after eight steps. The lab tables use arithmetic means over drawings and masks, with equal weight for each trial. The network cannot infer arbitrary large missing regions. In particular, replay can recover an image even after all internal evidence is lost.
