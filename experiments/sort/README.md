# Sorting waves

How can a row put itself in order when each position only sees one neighbour? In the first step, positions 1 and 2 consult each other, as do 3 and 4, and so on. A trained neuron says whether each pair should swap. Next, the pairings shift by one position. Alternating these two schedules lets numbers travel across the row, one place per step.

Try the nearly sorted row. The smallest number starts on the far right. The 32-number row needs 31 steps to finish, just one fewer than a completely reversed row. The reversed row makes 496 swaps while the nearly sorted row makes only 31. Many pairs can swap at once.

## What the neuron learned

This is a one-dimensional block automaton using odd–even transposition sorting. The schedule and swap operation are hand-written. Only the swap decision is learned. Neither the array length nor a target position is an input to the neuron.

`train.mjs` fits two perceptrons on the same 64 ordered pairs of ranks 1 through 8, including ties. Starting from zero weights and bias, the trainer visits pairs in ascending order, updating when the signed margin is less than one. A full pass with no updates ends training. A positive score means swap.

- **Centred** subtracts the pair's mean from each rank first. This choice makes the decision insensitive to adding the same amount to both ranks. The learned score simplifies to `2 × (left − right) − 1`.
- **Raw** uses the ranks directly. The learned score is `42 × left − 47 × right + 4`. It swaps 10 and 9 correctly but leaves 11 and 10 in the wrong order.

Both models fit every training pair. Across all 4,096 ordered pairs from 1 through 64, the centred model makes no errors. The raw model misses 185 needed swaps. Other training orders or learning methods could yield different raw weights.

## What to measure

An inversion is any pair of positions with the larger number on the left, even if far apart. Every swap here removes one inversion. A number can briefly reach its correct position and then leave it, so the count of correct positions can fall while inversions decrease.

With centred inputs, alternating pairs sorted all 96 shuffles within as many steps as there were numbers. With raw inputs, none of those shuffles finished within 64 steps. Fixed pairs can only sort neighbours within each original pair. A cut in the middle lets the two halves sort independently, but nothing can travel across the cut.

## Reproduce

Run from the repository root with Node.js.

```sh
node experiments/sort/train.mjs
node experiments/sort/test.mjs
```

Append `--record` to the respective command to regenerate `weights.mjs` or `measurements.csv`. The CSV has 612 runs covering three sizes, three schedules, both input choices and 34 starts per size (shuffle seeds 1 to 32, reversed and nearly sorted). A blank first-sorted tick means the row still had inversions after step 64.

Zipp runs a v4 graph with neighbour gathers, coordinate and weight matrix products, a threshold and conditional selection. The SoftN path evaluates the same neuron directly in JavaScript. Tests compare both Zipp backends and the portable path with a separate pair-by-pair simulation for every step, then verify that each connected section sorts under the centred rule.
