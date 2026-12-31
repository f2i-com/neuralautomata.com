# Five experiments in conversational memory

[Recall 4](https://neuralautomata.com/experiments/recall/) · [All five projects](https://neuralautomata.com/downloads/recall-labs.zip)

Each lab starts from fictional examples with separate, in-memory state. Zipp executes the seed 71 Recall 4 network using WebAssembly or CPU JavaScript. SoftN uses the same exported weights and portable JavaScript. The claims lab adds a separately fitted logistic estimator. The simulation rules, revision labels, graph links and decay settings are engineered. The neural weights stay fixed.

Use Run, Step and Reset to control each lab. Share settings includes the public setup and selected preset, never custom claims. Zipp saves a local JSON file. SoftN shows JSON to copy. Exports can include typed labels. Closing the lab discards its working state. The experiments never use saved Recall 4 conversations.

## Sleep

[Zipp](https://neuralautomata.com/experiments/recall-sleep/) · [SoftN](https://neuralautomata.com/softn/#recall-sleep) · [Full table](sleep.csv)

With seed 3, select **Sleep ×4 and compare**. Mira switched from lemons to plums. Her original column has the new value in the first of five cells. Four quiet shifts spread that vector without new tokens. Each branch receives an identical mask. The coloured cells show the state before repair. The guesses come from the original neighbour rule. A revision check protects the second answer from old copies. Use seed 8 to see what happens when no copy survives. Damage labels and revision numbers survive by design.

We varied the edited address and prior values across 16 stories with four masks each. Each condition uses these same 64 pairs. With half the cells erased at random, latest answers after the original repair rose from 35 to 51, 58, 60 and 61 over zero to four quiet shifts. Stale answers fell from 26 to 10, 3, 1 and 0. All three remaining misses lost their entire target column. After four shifts the guard released 61 answers, all correct (95.31% coverage). Counting a withheld prediction as a miss gives 95.31% accuracy over all questions.

The [test](pair-test.mjs) saves raw reads, original full repair, temporary adaptive reads and protected repair. It tests 0%, 25%, 50%, 75% and 100% erasure for scattered and grouped masks at zero and four shifts. Intermediate shifts use 50% scatter. These 1,472 measurements use the portable player with eight people and a single topic. They are separate from the multi-topic, three-checkpoint benchmark on the main Recall page.

## Contradiction

[Zipp](https://neuralautomata.com/experiments/recall-contradiction/) · [SoftN](https://neuralautomata.com/softn/#recall-contradiction) · [Methods and calibration](contradiction.md)

Compare a second person disagreeing with Ivy issuing a correction. Replay the original report after the correction and compare both policies. The optional form accepts a person, a source, a preference and a whole-number timestamp.

## Forgetting

[Zipp](https://neuralautomata.com/experiments/recall-forgetting/) · [SoftN](https://neuralautomata.com/softn/#recall-forgetting) · [Full table](forgetting.csv)

Advance 16 ticks and press Practice. Both traces begin at 1. With half-life 16, both reach 0.5. Rehearsing one with gain 0.5 restores half the gap to 1, bringing it to 0.75. Only clock ticks advance age. Repeat a query, redraw or copy a trace without resetting that age. Change preference writes a new fact and resets only its strength.

For a trace of strength s, after d ticks we compute s × 2^(−d / half-life). Rehearsal gives s + gain × (1 − s). The plotted forecast assumes no additional practice. The player scales only the selected vectors in a temporary read. The dashed threshold controls whether to show the prediction. Cutoff only leaves the vectors intact. No decay keeps both traces at full strength.

In 16 assignments swapping the practised person, we rehearsed every 16 ticks, then checked at ticks 0, 8, 16, 32, 64 and 128. The first sampled miss for all unattended faded traces was tick 16. At tick 128, the 16 practised traces still decoded correctly. The unattended facts also remained decodable with cutoff alone, even when the interface withheld them. The table records 576 reads across three rules and both traces. This is a simulation of imposed decay on one checkpoint.

## Association

[Zipp](https://neuralautomata.com/experiments/recall-association/) · [SoftN](https://neuralautomata.com/softn/#recall-association) · [Graph and controls](association.md)

Remove a link, add a meeting, or exclude a person. Read the direct answer and each related memory separately.

## Dreaming

[Zipp](https://neuralautomata.com/experiments/recall-dreaming/) · [SoftN](https://neuralautomata.com/softn/#recall-dreaming) · [Branch methods](dreaming.md)

Watch each synthetic write and compare against exact replay, shuffled preferences, sleep alone and an untouched control. Try applying the damage before replay.

## Reproduce

Use Node 24 in the checkout or the extracted kit, keeping the folder structure. The tests compare the recorded outcomes.

```sh
node experiments/recall-labs/pair-test.mjs
node experiments/recall-labs/contradiction-test.mjs
node experiments/recall-labs/contradiction-fit.mjs
node experiments/recall-labs/association-test.mjs
node experiments/recall-labs/association-measure.mjs
node experiments/recall-labs/dreaming-test.mjs
node experiments/recall-labs/dreaming-measure.mjs
```

The source checkout also supports `npm run build`, `npm test`, and, with the preview running, `python tools/recall-labs-check.py`. The browser tests compare the same guided actions on both Zipp backends and SoftN in desktop and phone viewports.
