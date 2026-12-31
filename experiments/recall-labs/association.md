# Recall · Association

[Open in Zipp](https://neuralautomata.com/experiments/recall-association/) · [Open in SoftN](https://neuralautomata.com/softn/#recall-association)

## Try it

Start with the chain and use Mira as the cue. Mira met Theo, then Theo met Ari. One hop reaches Theo. Two hops reach Ari too. Cut the link between Theo and Ari. Ari disappears from Mira’s suggestions. Inspect a suggestion and check that Mira’s own preference stays the same. Lena has a preference and no links.

Each fictitious encounter joins the two addresses that Recall used for the participants. Adding the same encounter again strengthens the link. Changing the decay factor affects the next encounter. Resetting rebuilds the preset at the selected decay. The seed shuffles which preferences people receive.

## What comes from the network?

[The player](association.mjs) teaches eight preferences through the Recall 4 parser and seed 71 checkpoint. The write head supplies each person’s address. The spelling lists contain no links between people and preferences. Every displayed preference comes from a separate model query. Inspection restores the original cells and focus. All state is local to this lab.

The [graph](association-graph.mjs) is an explicit association rule. It stores eight one-byte addresses and an 8 × 8 matrix of four-byte strengths, totalling 264 bytes in addition to Recall itself. This excludes JavaScript object overhead, transient query arrays and the user interface. Reusing an address clears its old links. Each new episode multiplies previous strengths by a decay factor in [0, 1] and adds one per distinct unordered pair. Repeated names within one episode cannot inflate the weight. No self-links are added.

Activation starts at the cue. Each hop returns a fraction α to that cue and divides the rest among available neighbours in proportion to the link strengths. A node without neighbours sends its share back to the cue. The default α is 0.35. After one to three hops the display takes up to three positive scores, excluding the cue, with ties broken by name slot. A score measures activation. It does not estimate whether a preference is true.

Missing, expired and disputed are reversible interventions. All three block suggestions and transmission through the affected person. Missing also erases the selected column on a temporary copy. The other two withhold a claim by policy. The example does not infer those states from conversation.

## Does a second hop help?

[Measurements](association.csv) use 128 synthetic worlds per scenario, seeds 1 through 128. Each world shuffles the person IDs. One of eight people stays isolated. In the grouped scenario there are two groups of three regular contacts plus one person who frequently appears with both groups. An undirected pair has sampling weight six within a group, four if it includes that frequent contact and one across groups. In the uniform scenario every pair of non-isolated people has weight one.

Each method sees the same first eight distinct training pairs, one episode each. A separate random stream samples 16 future pairs with replacement. We query both directions, giving 4,096 questions per scenario. The future may repeat an earlier pair. The unseen columns cover the subset of pairs absent from the training graph. The hub columns cover questions where the frequent contact is the desired result.

The graph benchmark ranks addresses only. A hit means the other participant appears in the first three suggestions. Mean reciprocal rank averages 1, 1/2, 1/3 or zero for a miss. Popularity orders people by degree, excluding the cue. The shuffled control tries 128 double-edge swaps per world, rejecting self-links and duplicate edges. Each person keeps the same degree. Edges all have unit strength here. The shuffled graph receives the same two-hop rule.

| Method | Grouped hits | Grouped reciprocal rank | Uniform hits |
| --- | ---: | ---: | ---: |
| Direct neighbours | 49.00% | 0.348 | 35.57% |
| Two hops | 60.47% | 0.384 | 46.97% |
| Three hops | 60.47% | 0.383 | 47.83% |
| Popularity | 50.51% | 0.310 | 51.12% |
| Shuffled, two hops | 48.71% | 0.292 | 47.19% |

No method suggested an isolated target. Asked separately about the isolated person, popularity returned spurious suggestions in all 128 worlds in each scenario. The graph methods returned none.

**List length matters.** In the grouped scenario the direct rule returned 2.18 names on average and two hops returned 2.89. We [matched the length on each query](association-budget.csv) by filling any short direct list with the most popular remaining people. The two-hop advantage shrank to 2.73 percentage points, with 2,477 hits against 2,365. A paired 95% bootstrap interval was +1.22 to +4.22 points. Under uniform sampling the difference was −0.90 points, with an interval from −2.66 to +0.88 points. We resampled entire worlds 5,000 times with seed 713309, keeping paired methods, both directions and all 16 contacts together. The improvement depends on the simulated encounter structure.

## Reproduce

Run from the checkout or the extracted kit with Node.js 24.

```sh
node experiments/recall-labs/association-test.mjs
node experiments/recall-labs/association-measure.mjs
```

The first command tests the portable model, Zipp CPU JavaScript and Zipp WebAssembly. The second replays and compares both CSVs, then checks the model separately across the three presets, four preference seeds and eight cues. All 96 direct answers stayed unchanged after inspection. It reports elapsed time per portable view, including the direct and suggested neural reads. Timings vary by machine. Add `--write` to the second command only to replace the two CSV files.
