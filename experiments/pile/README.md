# Sand symmetry

Can two copies of a grid disagree almost everywhere and still finish in exactly the same state? This experiment changes the order of updates in a hand-written Abelian sandpile. There are no learned weights.

## Local rule

Each site on a 33 × 33 square holds a nonnegative integer number of grains. A toppling spends four grains and sends one each to the north, south, east and west. A grain that crosses an edge is lost. There is no further input after round zero.

A site with height h can legally topple floor(h / 4) times before counting any incoming grains. Each round batches that many topplings per eligible site using the heights at the start of the round.

- **Parallel** allows every site to topple.
- **Checkerboard** allows only sites with even x + y in the first round, odd in the second, then alternates. The upper left corner is (0, 0).

A copy is stable when every height is below four, including the sites that skipped the current round. A round measures an update schedule, not equal computational work. The odometer records the cumulative number of individual topplings at each site.

## Inputs and measurements

Start every cell at zero, one or two grains. Add 512, 1,024, 2,048 or 4,096 grains. **Point** adds them all at (16, 16). **Patch** distributes them evenly across the central 3 × 3 square and puts any remainder at its centre. **Twins** splits the addition equally between two patches centred at (10, 16) and (22, 16).

Of the 36 configurations, 24 showed different heights at some round and 10 settled at different rounds. Every pair finished with identical heights and odometers site by site.

| Added grains and background | Most differing sites | Round of first peak | Parallel / checkerboard settled | Topplings per grid | Lost per grid |
| --- | ---: | ---: | ---: | ---: | ---: |
| Patch, 2,048 on zero | 253 | 72 | 389 / 389 | 77,764 | 80 |
| Patch, 4,096 on two | 993 | 226 | 663 / 664 | 338,752 | 3,972 |
| Point, 2,048 on zero | 0 | — | 385 / 385 | 78,465 | 80 |

The point cases match at every round. The centre fires first. After a bulk update every firing site has fewer than four grains left, and all incoming grains land on the opposite colour. Only that colour can be active next. A patch can start with both colours active.

The [CSV](measurements.csv) includes both settling rounds and a histogram of final heights. A blank first peak round means the copies never differed. These runs illustrate order independence on this finite open grid. They do not measure a critical exponent or establish a power law.

## Reproduce

From the repository root, run `node experiments/pile/test.mjs`. Use `--record` to replace the CSV after an intentional rule change.

The ZIPP graph uses the heights to index a table of legal toppling counts, masks those counts by schedule and sums the four neighbours. The SoftN implementation distributes grains directly in JavaScript. Tests compare all 13,747 rounds on each ZIPP backend with the portable version, count edge losses independently and verify mass conservation. A third implementation stabilises each initial grid with a stack and one legal toppling at a time, checking the final heights and odometers independently of either schedule.
