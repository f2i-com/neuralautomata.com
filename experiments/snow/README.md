# Snow stars

How does a single dot grow into a six-pointed pattern? Each site has six neighbours. A frozen site stays frozen. An empty site can freeze based on the number of frozen neighbours it had one step ago. All sites decide together.

## Try it

Start with one seed and use **Lace**. A gap touched by two branches stops growing because Lace accepts exactly one neighbour. Switch to **Solid** to let that gap freeze as well. Compare the number of ice cells with the number of exposed sides. A side along a hole counts just like one along the outside.

Then put one more seed next to the centre. At step 40 the Lace pattern has just 17 more frozen cells, yet 1,661 positions have changed. Some cells that would have frozen now have too many neighbours to freeze.

## Measurements after 40 steps

| Rule | Accepted counts | Ice cells from one seed | Exposed sides | Ice cells from two seeds | Changed positions | Two-seed rotation match |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Lace | 1 | 2,545 | 6,594 | 2,562 | 1,661 | 66.59% |
| Star | 1 or 3 | 3,097 | 4,422 | 3,138 | 997 | 83.21% |
| Solid | 1 or 2 | 4,921 | 486 | 5,002 | 81 | 99.18% |

The rotation match divides the number of ice cells with an icy partner after a 60° turn by the total number of ice cells. The turn is around the original centre. With one seed all three rules give 100% at every measured step. A score below 100% can reflect a shift away from the chosen centre. It does not exclude symmetry around some other point.

The entire initial state is a seed at axial coordinate (0, 0), with the optional second at (1, 0). The six directions are (1, 0), (0, 1), (−1, 1) and their opposites. Each update can move the boundary by at most one neighbour. The 85 × 85 array leaves the outer frame empty through step 40. No periodic edges or random choices affect the results.

## What the network learned

A network sees the count minus three. Eight shared tanh units feed three outputs with one score per rule. We fitted all 43 weights and biases using 1,400 full-batch Adam updates at learning rate 0.03 on mean binary cross-entropy. The training set contains all 21 local yes/no decisions across the seven counts and three rules. Each score above zero means freeze. The rounded checkpoint gets every decision right, with the smallest absolute score above 5.99.

The six directions, the permanent ice, and the three sets of allowed counts are hand-designed. The network learned a complete local table without seeing any grown shapes. Every direction contributes equally, so a single centred seed remains symmetric. This is an illustration of a geometric growth rule. It does not simulate the physics of ice formation.

The browser's ZIPP graph collects six neighbours per site, adds them up, evaluates the fitted network for the selected rule and keeps the previous ice. SoftN evaluates the seven possible inputs for each rule at startup, then applies those exact learned decisions live. Cell birth times are display data only.

## Reproduce

From the repository root, run `node experiments/snow/test.mjs` with Node.js 22 or newer. This repeats training, checks [the checkpoint](weights.mjs), runs all six starting configurations on both ZIPP backends and compares each frame and each site's freezing time with the portable model and an independent sparse simulator. The [CSV](measurements.csv) includes all 246 frames, starting from step zero. Changed positions count every site where the centre-only and extra-seed runs disagree at the same step.

Use `node experiments/snow/train.mjs --record` and `node experiments/snow/test.mjs --record` only when intentionally regenerating the checkpoint and CSV.
