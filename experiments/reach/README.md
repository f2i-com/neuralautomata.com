# Signal reach

How many input positions have a possible path to an output at the right end of a sequence? This interactive diagram traces the structural receptive field over ten updates. It uses hand-written connectivity rules. There are no trained weights, attention scores or text predictions.

## Try it

1. Choose **Local only**. At the default output position 64, set the left-neighbour count to two. By step 10, only inputs 44 through 64 can contribute.
2. Set the step slider to 2. Switch to **Read all every 3 steps**. Both configurations still reach the same five positions.
3. Choose **Step**. At step 3 the local path reaches seven positions. A prefix update brings in 57 more, so all 64 have a path.
4. Tap column 32. Input 33 stays unreachable even with prefix updates. Use the arrow keys, Home or End when the grid has focus to select another output. **Play** animates the rows and stops at step 10. **Reset** restores the original settings at step zero.

A mint square identifies an input with a local path. Purple indicates an additional input that needs the prefix operation at that depth. The selected output is marked in gold. Every row asks about the same output at a different depth. It is a map of possible dependencies. Even a fully connected input may contribute nothing in a trained system.

## Rules and checks

Each of the 64 positions begins with a set containing just its own input index. In a local step, each position takes the union of its current set and the sets of up to six immediate neighbours on its left, according to the chosen radius. A prefix step takes another union after the local step, reading all positions from 1 through the current position. It runs on steps 3, 6 and 9 when enabled. Future positions never participate.

The engine represents each set with two 32-bit words. The tests compare every bit to an independent formula. For position i, depth t and radius r, the earliest local input is max(1, i − rt). Every index from there through i is reachable, so the local count is min(i, 1 + rt). A prefix update makes the earliest index 1, which later steps preserve. These are exact connectivity counts. There is no dataset or sampling error.

At output 64 and radius 2 the comparison is as follows.

| Step | Local inputs | With prefix | Additional inputs |
| ---: | ---: | ---: | ---: |
| 0 | 1 | 1 | 0 |
| 1 | 3 | 3 | 0 |
| 2 | 5 | 5 | 0 |
| 3 | 7 | 64 | 57 |
| 6 | 13 | 64 | 51 |
| 10 | 21 | 64 | 43 |

[Measurements](measurements.csv) contains 275 paired counts across five radii, five output positions and eleven depths. The tests cover all seven radii and all 64 positions, checking both rules at 630,784 input-output combinations.

## Build and run

Open `index.html` directly or load `reach.softn` in a SoftN v2 host. The app requires no permissions and makes no external requests. Both run the same JavaScript. The SoftN archive runs inside the ZIPP lite sandbox.

Run these commands in this folder.

```sh
python pack.py
node test.mjs
```

The Python packer combines `engine.mjs` and `ui.js` into `reach.js` and writes a deterministic archive. Use `node test.mjs --record` to regenerate the CSV after changing the experiment. The website needs `index.html`, `reach.js`, `reach.css` and `assets/`.

To test the standalone page and the actual SoftN archive with a built SoftN runtime, Python Playwright and Chrome, run the following command.

```sh
python verify.py /path/to/softn.com/packages/@softn/container/dist/runtime --screenshots checks
```

The checks cover mobile touch and desktop pointer input, keyboard selection, both communication options, the radius and output controls, animation, reset, and the third-step jump. Omit the optional screenshot argument to avoid writing captures.
