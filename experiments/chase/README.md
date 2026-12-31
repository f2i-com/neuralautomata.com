# Colour chase

Can every square change colour while every boundary stays put? Start with **Random**, choose **2** neighbours and watch the edge count alongside the number of changing cells. Then try **3** on the same board. The colours change more slowly, but now the shapes move.

## The rule

Each square has eight neighbours, including diagonals. The 64 × 64 board wraps at opposite sides. A square looks for the next colour in the cycle 0 → 1 → 2 → 0. If the number of neighbours showing that colour meets the threshold, it takes that colour. Otherwise it keeps its current colour. All squares read the same old board before changing together.

This is a hand-written cyclic cellular automaton. There are no trained weights. The Zipp v4 graph gathers all eight neighbours, compares them with each square's next colour, sums the votes and chooses the new board. The portable JavaScript path runs the same rule for SoftN.

- **Pinwheel** starts with three straight-edged sectors. At threshold 3, curved fronts develop from those straight lines. At threshold 2, the entire board repeats every 12 steps from step 30 onward. Steps 30 through 41 are all distinct, then step 42 matches step 30 exactly.
- **Random** uses a reproducible grid of three colours for each seed from 1 to 32. Changing the threshold keeps the starting grid fixed.
- **Pair** uses the same random grid with colour 2 replaced by 0. Colour 1 can spread into 0 and lacks any rival that can take its place. That makes this a test of what happens when one link in the cycle is removed.

## Results

Each row below summarises 32 random starts at step 96. The last two columns give means for the final step.

| Threshold | All squares rotating | Frozen | Squares changing | Boundary changes |
| --- | ---: | ---: | ---: | ---: |
| 2 | 32 | 0 | 4,096 | 0 |
| 3 | 0 | 0 | 483.44 | 1,702.41 |
| 4 | 0 | 31 | 0.22 | 0.88 |

At threshold 2 every random start reached whole-board rotation between steps 12 and 19. Once every square advances, all relative colour differences stay the same. Each square still has enough neighbours showing its next colour and the process repeats forever. The picture has a fixed shape and cycles through three colourings.

At threshold 3 every random start still had changing boundaries at step 96. At threshold 4 only seed 17 still moved, with 7 squares changing and 28 boundary changes. Removing colour 2 produced a board entirely of colour 1 for all 32 seeds at each tested threshold. These observations cover this board size, these starting grids and the 96-step window.

## Reproduce

From the site root run `node experiments/chase/test.mjs`. The test checks both Zipp backends (WASM and cpu-js) and the portable path against a separate simulator that sends votes outwards. It compares every cell and metric at each step across 195 runs, checks the 12-step cycle and verifies [measurements.csv](./measurements.csv). Use `--record` to regenerate the CSV.

The file records steps 0, 1, 16, 48 and 96. Each row reports colour populations, squares that changed in the last step (`changed`), unlike pairs (`edges`) and pairs that switched between matching and differing (`moved`). These boundary counts use all 8,192 horizontal and vertical pairs, including across the seams. A displaced boundary can count twice, once where it disappears and once where it appears. At step 0 the change counts are zero by convention. The two final fields record the first step when no square changed or every square advanced, respectively. A blank means that event has yet to occur by this snapshot.
