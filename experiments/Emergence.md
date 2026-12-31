# Local rules, surprising outcomes

Three short experiments explore what happens when every site repeats one small decision. Each starts with a different question about emergence.

## Start here

Open one of the three projects in the SoftN player. The simulation runs locally. Each project includes its controls and does not require additional files or permissions.

| Project | Try this | What to notice |
| --- | --- | --- |
| [Living ink](ink/README.md) | Choose **Fixed 50%**, then **Stripes**. Compare the two grids at step 16. | Two patterns can have similar amounts of ink and very different lengths of boundary. |
| [Ghost jams](jam/README.md) | Leave **65 cars** in **One queue**. Replay the road and follow the gold car. Switch to **Open spaces**. | The marked car goes right or waits. After step 34 each gap goes left. |
| [Sand symmetry](pile/README.md) | Choose **Biggest split**, then **Settle**. Switch the view to **Grain count**. | At round 226 the grids differ at 993 cells. All 1,089 heights agree at rest. |

## What was learned?

Only Ghost jams has trained weights. A 21-parameter neural network reproduces the eight entries of the local traffic rule. It never sees a jam during training. The gold trace and flow counters have no effect on the model.

Living ink uses a hand-designed threshold neuron. The test isolates the contribution of the surrounding ring by replacing it with a constant. Sand symmetry uses an integer redistribution rule. It gives an example of how drastically a change in scheduling can alter a system on the way to a predictable final state.

A useful question for a learned cellular rule is which measurements must survive a change of conditions. In these experiments, equal ink coverage can hide different textures, equal final flow can hide different travel times, and equal final heights can hide different histories. Keeping the paired measurements makes each difference visible.

## Reproduce the results

The research ZIP includes the three SoftN projects, the model sources, CSV measurements and ZIPP runtime. From its root, run these commands with Node.js 22 or newer. No package install or network connection is needed.

```sh
node experiments/ink/test.mjs
node experiments/jam/test.mjs
node experiments/pile/test.mjs
```

The tests run the ZIPP WebAssembly and JavaScript versions and compare them with the portable implementations. They check the CSVs and the traffic checkpoint. Each experiment's README describes the independent checks and parameters.

## Research connections

* [Young's model of pattern formation](https://www.sciencedirect.com/science/article/pii/0025556484900609) motivates the two neighbourhoods in Living ink. [Self-organising textures](https://distill.pub/selforg/2021/textures/) explores how richer neural rules can learn textures.
* [Generalized deterministic traffic rules](https://arxiv.org/abs/adap-org/9705003) explores how a local driving rule affects flow. [Gilpin's neural formulation](https://arxiv.org/abs/1809.02942) and [Differentiable Logic Cellular Automata](https://arxiv.org/abs/2506.04912) give two approaches to learning discrete updates.
* [Dhar's sandpile review](https://arxiv.org/abs/cond-mat/9808047) gives the background to order independence. [Baburin and colleagues](https://arxiv.org/abs/2502.05989) study how cellular computation can withstand asynchronous schedules.

These are small independent experiments. The measurements above come from the included rules. The papers provide context for the questions.
