# Stamp echo

How can a picture vanish into a busy pattern and then reappear in eight places at once?

Start with the heart and eight neighbours. Pause at step 15 and go forward one step. Try the same jump from 31 to 32. Then change one pixel of the heart. Where will that change appear in the copies? Switch to four neighbours to see which copies disappear.

| Heart with eight neighbours | Lit pixels | Matching copies | Wrong pixels |
| --- | ---: | ---: | ---: |
| Step 15 | 614 | 0 of 8 | 598 |
| Step 16 | 272 | 8 of 8 | 0 |
| Step 31 | 2,198 | 0 of 8 | 2,182 |
| Step 32 | 272 | 8 of 8 | 0 |

## One decision per cell

Each cell counts its lit neighbours above, below, left and right. Eight-neighbour mode includes the four diagonals. The cell itself has no vote. Every cell updates at once. An odd count turns the cell on. An even count turns it off.

The neural network learned this decision from nine examples, one for each possible count from 0 to 8. Training used no pictures, step numbers or target locations. The count and the choice of neighbours are supplied by the experiment.

## Why powers of two?

Think of each lit pixel as sending one toggle to each neighbour. Two toggles at the same destination cancel. Trace the paths a toggle can take in two steps. Right then up lands in the same place as up then right. These two paths cancel, and the same pairing works for any two different directions. Only taking the same direction twice survives.

That gives the same rule with twice the spacing. Repeat the argument to get spacings of 4, 8, 16 and 32. Each pixel travels by the same offsets. Once the spacing reaches 8, the translated 7 × 7 pictures fit side by side without overlap, so the whole design reappears intact. This works for any binary stamp that fits the editor.

## Checking the result

The initial stamp sits at the centre (40, 40) of an 81 × 81 field. It reaches at most 35 cells from the centre within the 32-step run, leaving five empty cells of margin on each side. There is no wrapping.

At step *t* we look for a stamp centred *t* cells away in each selected direction. For a diagonal both coordinates shift by *t*. A matching window agrees in all 49 positions, including its dark pixels. Wrong pixels count every difference between the entire field and a blank field containing just those target stamps. A zero means every copy is present and there are no stray pixels. These comparisons only measure the result and never steer the next update.

Scoring starts at step 7, when the windows are guaranteed to be separate in both modes. An empty design remains unscored. The blank score entries in [measurements.csv](measurements.csv) mean that scoring has yet to start. The file contains steps 0 through 32 for three designs and both neighbourhoods.

## Reproduce

Run these commands in this directory with Node.js and the site's bundled ZIPP runtime available.

```sh
node train.mjs
node test.mjs
```

Training centres the input count by subtracting 4, then fits eight tanh units and a single output. A positive output lights the cell. All 25 weights and biases are trained with 1,200 full-batch Adam updates using binary cross-entropy. The starting offsets are evenly spaced. The script reproduces the saved values rounded to six decimal places and the tests verify all nine decisions.

ZIPP runs a version 4 graph that gathers each neighbourhood, applies the selected mask, evaluates the network and thresholds its output. The portable SoftN path evaluates the same network once for each count and reuses those nine decisions.

The test compares ZIPP WebAssembly, ZIPP CPU JavaScript and the portable path against an independent toggle simulation on a larger field. It checks every cell and the copy scores in 396 frames per ZIPP backend, including empty, solid and asymmetric custom stamps. It also tests all 49 single-pixel starting positions in the portable path. To regenerate the recorded files, run `node train.mjs --record` followed by `node test.mjs --record`.
