# Freeze and repair

Can a damaged flower rebuild while its surviving cells remain still? In [Bloom](../bloom/README.md), a frozen cell can continue to supply its stored state to a neighbour. We test the effect of stopping updates separately from the effect of blocking that state.

## What happened

When frozen cells remained readable, the flower reached 95% opacity overlap in 16–17 steps. Every location and mask size gave the same recovery time as its paired unfrozen control. At any step, the largest difference from the corresponding control was below 0.01 percentage points of overlap. Even freezing all 3,516 survivors left the erased cells free to recover.

Blocking outgoing signals made location matter. At radius 16, exactly 88 survivors remain available to send signals in each condition. When they form a ring along the cut, recovery takes 16–17 steps. When they are scattered, recovery takes 21–36 steps. On the first schedule, compare step 17 with step 33. At radius 15, no surviving signal reaches the wound before the release. Recovery then takes 46–47 steps from the cut.

These are the results **with outgoing signals blocked**. Times are first passages across 95% overlap. Ranges cover five paired schedules. Overlaps are arithmetic means at step 30.

| Radius | Frozen survivors | Outside frozen, steps | Random frozen, steps | Outside overlap | Random overlap |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 15 | 3,516 | 46–47 | 46–47 | 64.75% | 64.75% |
| 16 | 3,428 | 16–17 | 21–36 | 99.22% | 93.07% |
| 22 | 2,708 | 16–17 | 18–19 | 99.23% | 99.10% |
| 28 | 1,772 | 16–17 | 17–18 | 99.23% | 99.09% |
| 36 | 452 | 16–17 | 16–17 | 99.24% | 99.19% |
| 46 | 0 | 16–17 | 16–17 | 99.24% | 99.24% |

## How the experiment works

1. Grow Bloom for 90 steps on its 65 × 65 grid. Erase every state channel in a disc of radius 15 centred on (32, 32). This clears 709 cells. Call this step zero.
2. Copy the entire state and the random number generator into three branches. The control runs normally. In the outside branch freeze all cells strictly beyond the selected radius. In the random branch freeze the same number, sampled without replacement from the undamaged cells. At radii 15 and 46 the two masks coincide.
3. For steps 1–30 frozen cells keep their colour, opacity and positional signals. The erased cells remain eligible to update. With blocking enabled, neighbours omit the frozen cells when propagating position and treat their contribution to the four-cell colour mean as zero. A frozen cell remains visible.
4. Release the mask before step 31. Observe through step 60. All branches consume one firing draw per site on every step, including sites prevented from updating. Each site thus receives exactly the same random schedule in each branch.
5. Repeat for seeds 1, 7, 13, 29 and 43. The random mask uses a separate xorshift32 stream, with the same permutation across radii for a given seed. Each schedule uses one random permutation, so the five observed outcomes conflate variation in the update schedule and in the mask. The unfrozen controls repeat within each schedule for paired comparisons and count only once per seed.

The [CSV](measurements.csv) includes all 61 instants of each branch. Opacity overlap sums the smaller of the two opacities at each pixel and divides by the sum of the larger ones. RGB error is the mean absolute difference from the rendered reference on the 0–255 scale. Survivor drift averages absolute changes in raw RGBA since the cut, over all 3,516 survivors and all four channels. The survivor count tracks how many of those cells differ by more than 1/255 in any channel. Already active cells keep their positional signals fixed by construction. The final column records when that run first regained 95% overlap. The displayed readout only reveals it once the threshold has been reached.

## Why this is a useful control

A [2026 preprint by Masumori, Sato and Ikegami](https://arxiv.org/abs/2607.12403) reports impaired repair in a growing neural cellular automaton when small updates away from a wound are suppressed. Bloom has an explicit, hand-written positional scaffold and learned colour transitions for one target. Our experiment holds every update at a selected location, regardless of size. The results apply to this mechanism, flower and wound geometry. A next test could remove the position scaffold during training and repeat the intervention.

## Reproduce

From the repository root, run the following with Node.js 22 or newer.

```sh
node experiments/freeze/verify.mjs
node experiments/freeze/record.mjs --check
```

The first command checks the full 12-condition portable trajectory against fresh ZIPP WebAssembly output at every step and exercises the ZIPP JavaScript fallback. The second recomputes all five schedules and verifies both generated files. Run `node experiments/freeze/record.mjs` without `--check` to intentionally replace the CSV and portable data after changing the experiment.

The web engine in `index.mjs` runs the trained Bloom update on ZIPP. The SoftN edition in `portable.mjs` replays the exact seed-1 trajectories. It decodes changes to pixels and the survivor overlay, sharing the unfrozen branch across comparisons. Its six radii and two communication settings are all recorded. It does not run the neural network inside the container.
