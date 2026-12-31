# What can one local decision do?

Each experiment repeats a small decision. Choose **Keep result** on a Pattern lab page, change one setting and compare the pictures and measurements. The saved picture stays on the page until you remove it or leave.

## [Stamp echo](https://neuralautomata.com/experiments/copy/)

1. Pick Heart, all eight neighbours and step 15. Keep that result.
2. Advance one step. Eight exact copies emerge from a field of 614 pixels. The last score checks the whole field, so stray pixels matter too.
3. Draw a new shape, or switch to four neighbours. Try steps 31 and 32.

A small neural network learned the nine odd or even decisions. Doubling time cancels pairs of paths, leaving translated copies. The [study](copy/README.md) checks the network against a second implementation. See [Odd-Rule Cellular Automata on the Square Grid](https://arxiv.org/abs/1503.04249) for the underlying family and [Differentiable Logic Cellular Automata](https://arxiv.org/abs/2506.04912) for a different way to train discrete rules.

[Run in SoftN](https://neuralautomata.com/softn/#copy) · [Measurements](copy/measurements.csv)

## [Sorting waves](https://neuralautomata.com/experiments/sort/)

1. Choose Smallest last, reset and run. The shortest bar needs 31 steps to travel 31 places.
2. Start backwards. With alternating partners the last swap happens at step 32. Why did 496 swaps take so little extra time?
3. Try Shuffled, set 1 and keep the sorted result. Compare a centre wall, fixed pairs and raw numbers.

The [odd–even schedule](https://pages.cs.wisc.edu/~tvrdik/15/html/Section15.html) decides which neighbours can exchange places. Only the swap decision is learned. Two neurons trained on heights 1 to 8 both got the full training set right. When we subtracted the pair average from both inputs, the resulting model also sorted 96 of 96 larger shuffles within 64 steps. Our raw-input model finished zero. The [study](sort/README.md) gives both learned formulas and the limitations of this comparison.

[Run in SoftN](https://neuralautomata.com/softn/#sort) · [Measurements](sort/measurements.csv)

## [Colour chase](https://neuralautomata.com/experiments/chase/)

1. Replay the three slices. Watch the junctions curl.
2. At step 96 try Random with two neighbours. All 4,096 cells advance together and the outlines stay still.
3. On the same grid raise the threshold to three, then four. See if set 17 behaves like set 1.

This hand-written cyclic automaton is a control for learned local rules. Its [study](chase/README.md) measures the difference between changing colours and changing boundaries for 32 starting grids, a two-colour control and three sectors. See [Cyclic Cellular Automata in Two Dimensions](https://www.math.ucdavis.edu/~gravner/papers/cca.pdf) and [Threshold-range scaling of excitable cellular automata](https://math.ucdavis.edu/~gravner/papers/fgg.pdf).

[Run in SoftN](https://neuralautomata.com/softn/#chase) · [Measurements](chase/measurements.csv)

## Reproduce the measurements

Download and extract the [experiment kit](https://neuralautomata.com/downloads/rules.zip). Open any of the three .softn files in a SoftN player. The Pattern lab runs ZIPP graphs in the browser. The portable projects run equivalent JavaScript locally.

With Node.js 22 or newer, run these commands at the root of the kit or the repository. The runtime and trained weights are included. The checks compare ZIPP WebAssembly, ZIPP CPU JavaScript and the portable rules to independent calculations.

```sh
node experiments/copy/train.mjs
node experiments/copy/test.mjs
node experiments/sort/train.mjs
node experiments/sort/test.mjs
node experiments/chase/test.mjs
```

Each experiment directory includes the model, methods and data. Add `--record` to a test to replace its CSV. The two training scripts accept the same flag to replace their model weights. The site and packaging code are in the [full repository](https://github.com/f2i-com/neuralautomata.com).
