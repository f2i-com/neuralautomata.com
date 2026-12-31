# A maze with two notions of reachability

In the first maze, a one-cell opening cuts the shortest trip from 89 to 67 steps. The pulse still takes 115 steps. The first cell inside the narrow passage can fire, but a resting cell farther in sees only one firing neighbour. It needs two. With a two-cell opening that restriction lifts, and the pulse reaches the destination at step 78.

| Opening in the first maze | Shortest trip | First pulse | Neural prediction |
| --- | ---: | ---: | ---: |
| Closed | 89 | 115 | 115 |
| One cell | 67 | 115 | 115 |
| Two cells | 67 | 78 | 78 |

These numbers use the same starting footprint and the same open cells for all three methods. The goal times hold from either end of this particular maze.

## How the comparison works

* **Breadth-first search.** A central 3 × 3 square at the selected end starts at step zero. From any open cell, each of the eight adjacent open cells is one step away. Diagonals can cross corners. The shortest path runs from the edge of the initial footprint to the centre of the opposite endpoint.
* **Exact pulse.** We start from the same nine cells with no further input. A resting cell needs at least two firing neighbours to fire. It fires for two steps and recovers for fourteen. Each step reads the previous grid before writing any new state. The rule is the same one used by [Pulse Garden](../pulse/shared.mjs), on a smaller grid with a solid rim. Record the first step when each cell fires.
* **Neural prediction.** We replace the excitation decision with a trained 8 → 8 → 1 network. The eight inputs are firing bits from the previous predicted neighbourhood, ordered from north-west to south-east with the centre skipped. A ReLU layer feeds a logit. A positive logit triggers a resting cell. The walls, synchronous clock, recovery cycle and first-arrival readout are supplied. After initialisation the network receives no reference states, route or arrival times.

The centre wall is three cells thick. The opening runs from zero to six cells wide. The outer passages include bends and side rooms. The experiment reports arrivals through step 180. A site still blank at that deadline counts as unreached in this test.

## What the network learned

We recorded transitions of resting cells from 16 separate training layouts with seeds 100–115. Each layout used width equal to the seed modulo seven. Even seeds started on the right, odd seeds on the left. The 180-step runs produced 60 distinct eight-bit neighbourhoods. We train once per distinct input per epoch so that long periods of inactivity do not dominate the loss.

A shared 81-parameter network fitted those examples. After training, its decisions agreed with the hand-written rule on all 256 possible local inputs, including 196 absent from the training set. This explains the exact rollout agreement. Starting from equal states, the two updates give identical states at the next step, and the argument repeats. It is evidence of local rule imitation. We supplied the meaning of firing, the recovery mechanism and the physical connectivity. The results give no evidence of learned route planning or an advantage over the simple rule.

The ZIPP graph expands each predicted eight-bit mask into individual inputs and evaluates the learned network at every site. The portable implementation evaluates the same weights once for each of the 256 possible masks and then looks up those decisions as the grid evolves.

## Results on held-out mazes

The [measurements](measurements.csv) cover 12 held-out layouts, seven opening widths and two directions for 168 runs. All layouts share a generator. These are variations on one family of mazes. A single cell observed in two runs contributes two observations.

| Prediction compared with exact pulse | Reached or unreached agreement | Recall of reached sites | Mean absolute timing error |
| --- | ---: | ---: | ---: |
| Breadth-first search | 97.48% | 100% | 12.28 steps |
| Recurrent neural rule | 100% | 100% | 0 steps |

All 402,710 open cell observations were reachable by ordinary search. The pulse reached 392,564. Thus the search baseline has perfect recall yet misses the distinction between traversable cells and those a pulse can excite. In every tested layout and direction, a one-cell opening and a closed wall give the same pulse arrival time at the goal. Widening it to two cells always shortens the pulse trip in this family.

The CSV contains one row per trial. Accuracy uses all open cells. Recall divides correctly predicted arrivals by actual arrivals. Timing error averages absolute step differences over sites reached by both methods. Pool the error sums and divide by the total shared arrivals to reproduce the table. The goal columns separately record the first arrivals at the destination.

## Reproduce

From this folder, use Node.js 22 or newer. The saved model and tests need no Python installation.

```sh
node survey.mjs
node test.mjs
```

The survey compares the hand-written mechanisms independently of the learned weights. The test checks both ZIPP WebAssembly and JavaScript on every local input, compares their rollouts with the portable model and the original Pulse Garden update, verifies that the test layouts differ from the training layouts, and reproduces the full CSV using the portable predictor.

To retrain with PyTorch and regenerate the CSV from ZIPP WebAssembly, run these commands. They replace the local weights and data. The recorded fit used PyTorch 2.11 on CPU, seed 251 and 800 Adam updates.

```sh
python train.py
node test.mjs --record
```

## Related research

Earle and colleagues compare hand-coded search with neural pathfinding on grids. Their work motivates using shortest paths as a separate benchmark. [Pathfinding Neural Cellular Automata](https://arxiv.org/abs/2301.06820)

Fisch, Gravner and Griffeath study excitable threshold automata with automatic recovery cycles. Our version allows two successive firing ages to excite a neighbour. [Threshold-Range Scaling of Excitable Cellular Automata](https://arxiv.org/abs/patt-sol/9304001)

Gilpin studies how neural networks can replicate cellular updates learned from observations. Here the decision space is small enough to check exhaustively. [Cellular automata as convolutional neural networks](https://arxiv.org/abs/1809.02942)
