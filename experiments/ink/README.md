# Living ink

Can a cell produce both spots and winding stripes by changing a single number? Start from a noisy square and give all 4,096 cells the same hand-designed threshold neuron. Each step reads the previous grid. The square wraps on both axes. There are no coordinates, target image, learned weights or random draws after initialisation.

## Rule

Each cell measures the fraction of ink nearby and in a surrounding ring.

* **Inner disk.** Include the cell and all neighbours within squared distance 5. Count the ink cells among these 21 sites as `A`.
* **Outer ring.** Count ink cells at squared distances above 5 and up to 25. Call that count `B`. There are 60 sites here.
* **Decision.** Add the bias in percentage points to the inner percentage. If this exceeds the outer percentage, turn on. If it is less, turn off. On a tie keep the previous value.

Multiplying the difference by 21 gives the integer score `100 A − 35 B + 21 bias`. A filled neighbour in the inner disk favours ink and a filled neighbour in the outer ring opposes it. In the fixed 50% control we always use `B = 30`, removing all spatial information from the ring while keeping the reference level at half occupancy.

## Paired experiment

Each of 16 seeds starts six runs with identical initial noise. These are the mean results after 16 updates. An island is a group of ink cells connected horizontally or vertically, including across the seams. A boundary edge is a pair of adjacent sites with different values. Each of the 8,192 horizontal and vertical edges counts once.

| Reference | Bias (points) | Ink coverage | Ink islands | Boundary edges |
| --- | ---: | ---: | ---: | ---: |
| Ring | −15 | 21.73% | 43.31 | 877.00 |
| Ring | 0 | 50.02% | 4.31 | 1,320.50 |
| Ring | +15 | 77.92% | 1.00 | 890.25 |
| Fixed 50% | −15 | 0% | 0 | 0 |
| Fixed 50% | 0 | 45.93% | 1.50 | 395.75 |
| Fixed 50% | +15 | 100% | 1 | 0 |

At zero bias the ring produces about 3.34 times as many boundary edges as the fixed reference. Both cover roughly half the grid, so coverage alone misses the difference in texture. At −15 the ring allows separate ink spots to persist where the fixed control empties every grid. At +15 a connected field of ink can surround many holes, which the ink island count does not distinguish.

These are snapshots at a chosen time. Some runs still change after step 16. Boundary counts describe how often neighbours differ and cannot alone distinguish noise from organised stripes.

## Reproduce

Run `node experiments/ink/test.mjs` from the repository root with Node.js 22 or later. The test checks [measurements.csv](measurements.csv) for seeds 1–16 at steps 0, 1, 2, 4, 8, 16 and 32. The change count compares each grid with the immediately preceding step, with zero recorded at initialisation. Use `--record` only to regenerate the CSV after an intentional change.

The browser's ZIPP graph gathers 81 sites per cell, multiplies the patches by the shared weights and applies the threshold and tie rule. The SoftN guest computes the same counts with horizontal sums. Both can reuse a grid after an update changes no cells. Tests compare every step on ZIPP WebAssembly and CPU JavaScript with the portable rule, check sampled updates against a direct distance calculation and independently verify island and edge counts.
