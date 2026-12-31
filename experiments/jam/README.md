# Ghost jams

On a ring of 100 sites every car can move one place to the right if the site ahead is empty. Cars decide simultaneously. Even a car about to move still occupies its original site for that decision.

## Follow a single car

Start with 65 cars packed together. At first only one car can move. By tick 34, 35 can move and 30 must wait. This split persists. From that point the entire occupancy pattern shifts one place **left** per tick, including the block of stopped cars. The tracked car spends time waiting and moves 49 places **right** in the first 100 ticks. No car reverses. The apparent motion belongs to the queue.

An empty site in front of a car gets filled, and a new gap opens behind it. When all gaps are isolated, every gap moves left each tick. Below half density, once all cars are isolated, every car moves right. At exactly half density the settled state alternates between two patterns. A one-place shift in either direction would give the same picture.

## A learned update

Every site sees three binary inputs, its left neighbour, itself and its right neighbour. With a vacant centre, the left neighbour decides the new value. With an occupied centre, the right neighbour decides. Reading the eight outputs from input 111 down to 000 gives 10111000, or elementary rule 184.

The network saw all eight labelled triples during training. It saw no trajectories or examples of queues. With four tanh units and one output it has 21 fitted parameters. Training uses 1,200 full-batch gradient updates on mean binary cross-entropy at learning rate 0.5. We round the checkpoint to six decimal places. The next bit is one when the output logit exceeds zero. All eight decisions are correct with a minimum absolute logit of 4.608. This is an exhaustive local fit. The experiment asks what repeating that rule does across space and time.

The ZIPP graph gathers the wrapping neighbourhoods, applies both neural layers and thresholds all outputs in parallel. SoftN runs the same weights in JavaScript. The displayed car and flow counters are passive measurements.

## Flow and starting position

For each row, count cars with a clear site ahead. Divide by 100 for flow in moves per site per tick or by the number of cars for mean speed. Every move needs one car and one empty destination. The smaller of the two counts sets the maximum on that ring. Every tested start reached this limit. The largest sustained flow was 0.50, at 50 cars.

| Cars | Start | Tick at capacity | Moving at tick 100 | Stopped at tick 100 | Total moves in 100 ticks |
| --- | --- | ---: | ---: | ---: | ---: |
| 35 | Packed | 34 | 35 | 0 | 2,905 |
| 50 | Packed | 49 | 50 | 0 | 3,775 |
| 65 | Packed | 34 | 35 | 30 | 2,905 |
| 65 | Random, seed 1 | 5 | 35 | 30 | 3,479 |
| 65 | Even | 0 | 35 | 30 | 3,500 |

The CSV counts moves enabled in the displayed row for instantaneous values. Totals count the 100 transitions from row 0 through row 100. The tracked car starts at the first occupied index. Its distance depends on this choice. This idealised single-speed ring has no overtaking, random braking or reaction delays.

## Reproduce

Run `node experiments/jam/test.mjs` from the repository root with Node.js 22 or newer. This repeats training, checks the checkpoint and verifies [the measurements](measurements.csv). Each car count from 1 through 99 has a packed run, an evenly spaced run and eight Fisher–Yates shuffles with seeds 1 through 8. Across 990 runs per backend the test checks every row against a separate car-by-car simulator, compares the portable version with ZIPP WebAssembly and JavaScript, and verifies the direction of the pattern after capacity is reached.

To intentionally regenerate the outputs after changing the experiment, run `node experiments/jam/train.mjs --record` followed by `node experiments/jam/test.mjs --record`.
