# Bloom

Can two identical blank frames have different futures? Run the trained flower for 90 ticks, then erase a disc centred at (32, 32). With radius 44.9 the visible image disappears, yet four corner cells keep a position signal. With radius 46 the signal also disappears. In the first case the flower returns. The second case stays empty.

## What the cells do

Each step selects about half of a 65 × 65 grid with a seeded pseudorandom generator. Selected cells read the previous tick's state. The boundary has no wraparound.

* **Fixed transport rule.** One central seed carries the phase origin. Each active cell stores horizontal and vertical sine and cosine pairs at periods of 96, 48, 24, 12, 6 and 3 cells. A newly reached cell rotates each adjacent signal through one grid step and averages the results. Active cells retain their phases. A cut clears all state in the disc.
* **Learned colour rule.** A shared 32 → 64 → 64 → 4 network takes 24 phase values, four local colour and opacity values, and their four-neighbour mean. It has two ReLU layers and 6,532 parameters. ZIPP runs the network and clamps its output to [0, 1]. Inactive cells without active neighbours stay empty.
* **Display and scoring.** The renderer composites premultiplied colour over navy. The position view maps five phase channels to false colour. The reference image is used for comparison and scoring only. A test zeros that image during replay and checks that the generated pixels stay identical.

This is a hybrid cellular automaton. Its weights encode a single procedurally drawn flower. The transport rule supplies relative position and enables recovery from surviving cells. These measurements test the combined system on different update schedules for this one shape. They cannot establish generalisation to new shapes or learned positioning.

## Measurements

[CSV](measurements.csv) and [JSON](results.json) contain five seeded ZIPP WebAssembly runs for each condition. Each cut starts from an independent 90-tick growth run. The table reports mean soft overlap immediately after the cut and the range of first ticks reaching 95% overlap.

| Cut | Centre | Radius | Initial overlap | Ticks to 95% |
| --- | --- | ---: | ---: | ---: |
| Upper petal | 32, 12 | 9 | 89.26% | 7–8 |
| Centre | 32, 32 | 15 | 64.75% | 16–17 |
| Side | 47, 32 | 19 | 58.06% | 22–25 |
| Four corners survive | 32, 32 | 44.9 | 0% | 68–71 |
| Entire grid | 32, 32 | 46 | 0% | Never |

Soft overlap divides the sum of cellwise opacity minima by the sum of maxima. It ignores colour. The accompanying RGB error averages absolute differences over the full rendered grid on a 0–255 scale. At tick 90 before damage, mean overlap was 99.24% and RGB error was 3.55. Active fraction counts cells with a position signal, including cells in dark regions.

## Reproduction

Run these commands from this directory with Node 24. The shipped checkpoint is sufficient for both.

```sh
node verify.mjs
node verify.mjs --record
```

The first command tests growth, deterministic replay, reference independence, agreement with the CPU JavaScript backend, repair and extinction. The second also rewrites both data files.

For optional retraining, run `python train.py` with NumPy and PyTorch. This replaces `model.mjs` and `target.mjs`. Run the recording command again to update the measurements. The original run used Python 3.11, NumPy 2.4.3, PyTorch 2.11.0+cu128, GPU 0 and seed 802. Numerical results may vary with hardware.

The training script draws an eightfold rosette at 8 × 8 samples per cell. It computes the exact phase signals for training and perturbs prior colours and neighbour averages. The model learns one-step transitions toward the target, with a gain of 0.80 to 0.85 depending on neighbour opacity. Training uses 20,000 Adam updates on the full grid with cosine learning-rate decay. All recurrence and damage measurements come from the exported browser model.
