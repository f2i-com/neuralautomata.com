# Neighbourhood experiments

Three experiments ask how much a group of cells can do with very little information. Open a .softn project in the SoftN player or follow one of the demo links. The blue example button changes the setup and runs the comparison. Use Reset to rewind with your settings, Step to advance once and Run to watch the updates.

## [Snow stars](https://neuralautomata.com/experiments/snow/)

Click **Grow both from one seed**, then add the second seed again. Gold marks cells present in just one crystal. On the lace rule at step 40, a change of only 17 in the ice count hides 1,661 positions that differ. With six neighbours, an empty cell has seven possible neighbour counts. The network learned those decisions for three rules. It never saw an image of a crystal.

[Model and measurements](snow/README.md) · [Digital snowflakes](https://math.ucdavis.edu/~gravner/papers/hl.pdf) · [Learning graph cellular automata](https://arxiv.org/abs/2110.14237)

## [Fireflies](https://neuralautomata.com/experiments/sync/)

Try one opening at step 48, then close it. Set 1 synchronises sooner through the single gap than with all links. Set 4 reverses this. Across the same 32 starting grids, the gap sped up eight runs, tied four and slowed twenty. This is a hand-written timing rule. Matching colours mean matching beats. The graph counts the largest group sharing a beat.

[Rule and measurements](sync/README.md) · [Lyu’s firefly model](https://arxiv.org/abs/1407.1103) · [Synchronisation time](https://arxiv.org/abs/1610.00837)

## [Local vote](https://neuralautomata.com/experiments/vote/)

Choose 324 errors and step 35. A square survives five local votes and disappears with three. A continuous band survives both rules. A gap lets three votes remove it by step 44. The two neurons learned their complete local voting tables. We changed the shape while keeping the number of errors fixed. No fresh errors arrive after the start.

[Model and measurements](vote/README.md) · [Toom’s voting rule](https://arxiv.org/abs/math-ph/0102009) · [Neural memory under noise](https://arxiv.org/abs/2508.15726)

## Repeat the checks

From the root of the ZIP or the website repository, run these commands with Node.js 22 or newer. The ZIP includes the ZIPP runtime and all inputs.

```sh
node experiments/snow/test.mjs
node experiments/sync/test.mjs
node experiments/vote/test.mjs
```

The tests check the measurements, compare both ZIPP backends with the portable rules and use independent checks for each experiment. The measured outcomes above are from these demonstrations. The papers explain the research behind the questions.
