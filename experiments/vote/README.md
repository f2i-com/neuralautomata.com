# Local vote

Can cells repair a shared bit by asking fewer neighbours? Every cell on a 36 × 36 grid starts at zero except for a set of errors marked one. Both copies start with the same errors. There are no new faults during the 64 updates.

* **Five votes** use the centre cell and its north, east, south and west neighbours.
* **Three votes** use the centre cell and its north and east neighbours. This is [Toom’s north-east-centre rule](https://arxiv.org/abs/2101.12682).

The majority wins at each site. All decisions use the preceding grid. The right edge connects to the left edge and the bottom connects to the top. Only the observer knows which value is correct. Recovery requires **zero errors** across all 1,296 cells.

## Try the same 324 errors

A square 18 cells wide has four corners. Even at a corner, the five-vote rule sees three errors including itself. The square stays put. Under three votes, the top right corner sees two correct neighbours and flips. That exposes the next two sites. The whole square disappears after 35 steps.

Now stretch the errors into a band nine rows high that wraps around the grid. Every error has an eastern neighbour that agrees with it. Neither rule removes the band. Cut one column out and put those nine errors in a short row above the band, just west of the cut. The three-vote rule can get started again.

| Shape | Five votes at step 18 | Three votes at step 18 | Five votes at step 64 | Three votes at step 64 | First clear step with three votes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Square | 324 | 153 | 324 | 0 | 35 |
| Band | 324 | 324 | 324 | 324 | None |
| Cut band | 324 | 198 | 324 | 0 | 44 |
| Scattered, seed 1 | 50 | 0 | 50 | 0 | 11 |

## Does it work on scattered errors?

At each damage level we shuffled a fixed number of errors over all 1,296 sites with 32 reproducible seeds. The table counts how many grids recovered completely by step 64.

| Initial errors | Five votes | Three votes |
| --- | ---: | ---: |
| 144 | 22 / 32 | 32 / 32 |
| 324 | 0 / 32 | 32 / 32 |
| 576 | 0 / 32 | 31 / 32 |

With 576 errors and seed 17 the three-vote grid still had 87 errors at step 64. Ten sites changed on that last update. We cannot infer its eventual state from this sample. The experiment changes both the number of voters and their directions. We cannot credit the smaller vote count alone for the difference. The uncut band also shows why a finite grid with wrapping edges matters.

## What did the neurons learn?

Each rule uses one threshold neuron. We trained on the full table of majority labels, 32 examples for the five inputs and eight for the three. A perceptron starts with zero weights and changes its weights and bias whenever a label has a signed score below one. Both runs had no updates on pass seven. The neurons make exactly the same decisions as the two majority rules. Training never uses the damaged patterns or the recovery totals.

The browser uses a ZIPP graph to gather each neighbourhood, multiply by the learned weights and threshold the sum. The SoftN implementation uses the same fitted parameters in JavaScript. A separate reference implementation counts votes directly.

## Reproduce

Run `node experiments/vote/test.mjs` from the repository root using Node.js 22 or newer. The test retrains both neurons, checks all local inputs and compares the two ZIPP backends and the portable implementation with the independent reference over 105 paired runs. The [CSV](measurements.csv) includes snapshots and the first step with no errors. A blank recovery time means that the grid had errors through step 64.

After an intentional change, run `node experiments/vote/train.mjs --record` to update the weights and `node experiments/vote/test.mjs --record` to regenerate the measurements.
