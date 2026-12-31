# Memory studies

Each demo runs live. The web version uses Zipp v4 graphs and the portable SoftN version uses the same rule in JavaScript. These are controlled, small-scale demonstrations. The four grid studies use designed threshold rules. Only Selective links has learned parameters.

## Selective links

[Cue trace](https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/influence) holds the symbols in two rows of length 64. They differ only at the marked letter. A recurrent network updates every position from its own state, its two left neighbours and a fixed input. The full version also reads a weighted combination of the entire earlier prefix including the current symbol on steps 3, 6 and 9. The original network and checkpoint stay frozen here.

The added gate learns how many of those three opportunities to use. A budget of two permits the first two reads, for instance. We ran each budget on the same 64 training pairs (seeds 30001 through 30064) at distances 21, 32, 43, 54 and 63. The fitted score at each distance is the fraction of correctly identified letters after step 10. The gate linearly interpolates between those five distances. At the start it picks the budget with the largest predicted accuracy minus the selected price per read in percentage points, favouring fewer reads on ties. It only sees marker distance and price. Its decision applies to both sequences. The price is a preference for limiting communication, with no measured time or energy units.

The gold marker above each panel points to the changed letter. Rows run from step 0 at the top to step 10 at the bottom. Brightness shows how much the predicted distribution changes between the two inputs, using total variation. A gold dot on a row marks a prefix read. Each lower bar shows probability given to one true letter at the last position. Mint dots signal a correct top guess and pink dots signal a miss.

[Results](selective.csv) use seeds 1 through 64, separate from the gate fit. At price 15 and distance 21 the gate used one read and recovered 113 of 128 letters. All three reads recovered 128. At distance 27 the gate used two and both recovered all 128. At distance 63 both used three and recovered 90. The training range of the original Cue trace checkpoint was distances 1 to 42. The separate gate was fitted up to 63.

## Four local memory experiments

Each of 64 addresses has a 4 × 4 square. A cell stores eight signed bits. The two signs represent zero and one, and a missing bit abstains. Each bit takes a synchronous majority vote among itself and up to four edge neighbours inside that square. Ties keep the previous bit. The shared threshold unit uses weight 1.125 for self and 1 for each neighbour, so the extra eighth only breaks ties. A white frame marks the readout cell in row two and column two of every square. A correct answer must match all eight original bits. The small line below each grid tracks correct answers over steps 0 through 12, or answers matching the donor in Memory graft.

All four CSVs give per-set results for steps 0, 1, 6 and 12 on 16 matched sets. A blank donor field means the comparison does not use a donor. Results below are totals over 1,024 readouts per condition at step 6. Repeated measurements share initial conditions.

* [Memory graft](transplant.csv) writes two separate grids with distinct random bytes at corresponding addresses. Each donor byte is drawn separately, rejecting equality with its recipient so the two sources are distinguishable. We transplant full cell states at the same addresses, grouping cells into whole squares on the left or scattering them on the right. With 25% donated, the two grids gave 256 and 59 donor answers. At 75% they gave 768 and 964. Both grids share their addressing convention and rule. No translation between learned codes is involved.
* [Missing cells](distributed.csv) clears the same sites in both grids once, then lets every site update again. One grid starts with one randomly located copy per square, the other with sixteen. This uses more storage for redundancy. At 70% erasure (717 of 1,024 sites), scattering the losses yielded 313 and 1,021 correct. Erasing square by square gave 306 and 320. A square with no surviving copy cannot recover.
* [Quiet repair](sleep.csv) gives both grids identical initial bit flips. The left holds still while the right updates without external input or further noise. The grids have equal elapsed time and different amounts of computation. At 75% damage, flipping one independently selected bit per affected cell gave 238 and 1,010 correct. Flipping the same bit across all affected cells gave 238 and 60. A shared mistake can spread through voting.
* [Early exit](adaptive.csv) compares a fixed update schedule to a local decision. A cell with eight filled bits keeps sharing them but skips all further updates of its own. With one clean starting copy per square both grids returned 1,024 correct, with 98,304 and 40,656 logical cell updates. At eight copies and 25% wrong, the totals were 889 and 815 correct with 98,304 and 12,025 updates. A complete but incorrect byte can get locked in. We count real sites submitted for updates, excluding batch padding, bookkeeping, scanning and drawing. These counts do not imply wall-clock speedups.

## Verification

From the site repository root, run the following.

```sh
node experiments/minds/train.mjs
node experiments/minds/test.mjs
```

Append `--record` to the first command to regenerate the fitted gate and to the second command to regenerate the CSVs. The test replays all measurements in JavaScript. For each combination of controls it compares set 1 at every step with the Zipp WebAssembly and CPU JavaScript backends. The four grid studies also check those steps against an independent vote tally with explicit tie handling.

## Source notice

`checkpoint.mjs` is copied unchanged from this repository's Cue trace experiment. `cue.mjs` adapts its `index.mjs` to allow a prefix budget. The [original files](https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/influence) and these modifications use the included [Apache License 2.0](LICENSE). The gate trainer fits a scheduling policy only.
