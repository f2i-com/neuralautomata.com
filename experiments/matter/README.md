# Matter and computation

Five small experiments ask what a shared rule can build or calculate. Each runs live in a browser with ZIPP and in a portable SoftN app using the same fitted coefficients. The experiments make the routing, input signals and comparisons explicit. Those parts are supplied by the program.

## Tiny pictures

**Try it.** Open Ripples at step six, then try straight lines. Repeat on Sharp tiles. Which version uses less space? Which version misses fewer shades?

[Model](compression.mjs) · [Measurements](compression.csv)

Each picture has 129 × 129 single-byte brightness values. The colours are a shared display scale. The encoder keeps every eighth row and column at their intersections, including both edges. The decoder starts with those 17 × 17 samples. One round fills the horizontal midpoints and the next fills the vertical ones. Repeat for gaps of eight, four and two. Until a position is available, the preview shows the nearest known sample.

A midpoint starts at the mean of its two nearest samples. A network with four inputs, eight ReLU units and one output predicts a correction from the surrounding four samples, each centred on that mean and scaled by 1/256. At an edge the outermost available sample repeats. The decoder rounds and clips the result to a byte. The simpler control uses the mean alone. The targets and reference scores never enter the decoder.

The network trained for 2,200 updates on 8,192 generated one-dimensional wave segments with one in sixteen replaced by a sharp transition. Training minimised squared midpoint error. All 49 parameters, including biases, were rounded to multiples of 1/256. These are illustrative test scenes, and the training recipe was adjusted while developing the examples. Their scores are descriptive.

### What fits in the file?

`encode` returns a real byte array and `unpack` reconstructs its sparse grid and network parameters. Both formats use the same header. The byte count excludes the executable decoder and display palette, which are shared by all images.

| Component | Learned | Straight lines |
| --- | ---: | ---: |
| Header | 8 B | 8 B |
| 17 × 17 samples, one byte each | 289 B | 289 B |
| 49 signed 16-bit parameters | 98 B | 0 B |
| Total | **395 B** | **297 B** |
| Raw bytes divided by file size | 42.1× | 56.0× |

The header stores a marker byte, version, two-byte square side length, stride, method flag and two-byte parameter count. Multibyte numbers are little-endian. Each layer stores its row-major input-to-output matrix followed by biases. Samples follow in row order. The original is 16,641 raw bytes. Neither format uses entropy coding. This comparison has no JPEG or PNG baseline.

| Picture | Learned mean error | Straight-line mean error |
| --- | ---: | ---: |
| Ripples | 6.17 | 10.34 |
| Folded cloth | 5.19 | 12.69 |
| Sharp tiles | 45.79 | 39.43 |

Mean error is the mean absolute brightness difference over all 16,641 pixels, on a scale of 0 to 255. On tiles both methods did worse than the initial nearest-sample preview (32.32). Extra refinements can blur abrupt edges.

## Shared shores

**Try it.** Remove the eight-cell border. Every pink pixel marks a height that disagrees with the continuous map. With a two-cell border, find the first step where errors appear.

[Model](worlds.mjs) · [Measurements](worlds.csv)

A deterministic function of world coordinates and a seed combines coarse hills with finer noise. Every update applies the same fitted local filter to a height and the four directly neighbouring heights. The result rounds to a byte. The filter is a single linear neuron fitted by least squares to denoise 30,000 simulated sloped patches. Directional coefficients were averaged, normalised to preserve flat patches and rounded to units of 1/256. Its centre weight is 88/256 and each adjacent weight is 42/256.

An 80 × 80 reference region uses eight extra cells around its perimeter. The comparison makes four 40 × 40 pieces independently, each with its own border of zero, two or eight extra cells. The outermost value repeats at the edge of each piece. Only the interiors are scored. At step eight in the first world, Home had 1,717 changed heights with no border, 624 with two cells and zero with eight. The maximum difference was respectively 26, 4 and 0.

No signal travels more than one square per step. After eight steps, eight extra cells suffice for exact agreement. That guarantee comes from the local dependency radius and consistent starting data. The whole-map and separate-piece calculations never exchange results. Persistence means returning to the same seed, coordinates and step regenerates the same terrain. There is no saved player state or simulation of erosion.

## Carry chain

**Try it.** Add one to 127. Step through the gold arrows from right to left. Then close the registers after one step.

[Model](circuits.mjs) · [Measurements](circuits.csv)

Eight one-bit cells share a network with five inputs, twelve tanh units and six outputs. Inputs are A, B, carry in, write enable and previous saved bit. The first five outputs are gated versions of sum, XOR, AND, OR and copy A. A closed register returns its previous bit. The last output is the outgoing carry. The program picks a requested output, thresholds at zero and connects carry to the next higher bit on the following step for addition. Carries still travel when the register is closed. The input numbers never change within a run.

Training used all 32 possible input combinations and supervised all six outputs with binary cross-entropy for 1,200 updates. The test checks all 192 decisions. The multi-step wiring and timing are designed. The network saw no eight-bit arithmetic examples during training. The supplied sums fit in eight bits.

With continuous writes, 127 + 1 gives 126 on step one and 128 on step eight. Stopping writes after step one preserves 126. Disabling them entirely keeps the initial zero. The gates without carry settle on step one when writes are enabled.

## Seed portraits

**Try it.** Choose a flower, butterfly or jellyfish. Change the shape label halfway through the run and see which parts keep the old design.

[Model](morph.mjs) · [Measurements](morph.csv)

On step one a seed at the centre of a 65 × 65 grid chooses its colour. Every newly reached cell sends its two signed offsets from the centre and its shape label to eight neighbours. The receiving cell adds the displacement of that link. All incoming paths to a site agree on its coordinates. Each cell paints once. The halfway intervention changes the label in the ring 16 cells from the centre and propagates the next shape in the list outwards. The target stays fixed.

The shared network has two 32-unit tanh layers and six colour scores including background. Its eleven inputs are normalised x and y, absolute x, squared radius, sine and cosine of each coordinate at frequency 3π, and three shape indicators. Training used the three original drawings generated in [train.py](train.py), 4,200 minibatches and cross-entropy. The shapes, position channels and expansion schedule are given. The network learns the mapping from the local signal to colour. This measures reconstruction of familiar designs. It provides no test of generalisation to unseen objects.

The score counts exact colour matches over cells painted in either image. Empty background in both pictures earns no credit. At step 33 the flower matched 1,872/1,891 (99.0%), the butterfly 1,488/1,519 (98.0%) and the jellyfish 1,109/1,252 (88.6%). After switching from the flower signal to the butterfly halfway through growth the score fell to 998/2,138 (46.7%).

## Broken wires

**Try it.** Start with scattered damage, then line the same number of broken cells up in one column. Open one gap and watch the answer spread out again.

[Model](repair.mjs) · [Measurements](repair.csv)

Each of sixteen rows starts the same calculation. Column one reads the first input bit. Each new column combines its own input bit with the previous answer using the XOR output of the Carry chain network. A one flips the answer and a zero keeps it. Gold means an odd number of ones so far. Mint means even.

The two arrays share the input and the same fault mask. In the first, cells read only the previous column in their own row. In the second, they can also use either adjacent row in that column, preferring the straight connection, then above, then below. A broken or unreachable cell supplies nothing. Every available parent has the same answer by induction. This is redundancy with explicit local routing. The network learned the bit operation. It has no learned fault detector and dead cells never heal.

After 16 steps the first scatter pattern leaves zero live straight outputs and sixteen with detours. A solid wall breaks both systems. Moving one broken cell from the wall to an earlier column preserves the 16 faults and restores fifteen outputs on the right. The no-fault comparison gives sixteen in each. Blank answer fields indicate no available output. The reference answer depends only on the input prefix. Repeated seeds for the fixed layouts produce identical observations.

## Reproduce

Run from this directory with Node.js 22 or later. Keep [studio.mjs](../studio.mjs) one level above and the site's ZIPP runtime at `../../zipp`.

```sh
node test.mjs
```

The test compares the JavaScript SoftN path and ZIPP WebAssembly and CPU JavaScript backends across all 108 control combinations, including step zero. It checks 1,302 frames, all six outputs of the binary classifier on all inputs, payload lengths, overlap between adjacent map visits, arithmetic results, reachable lanes and rendered output at the start and finish. The CSVs contain one row per combination and step, including repeated controls. They are deterministic trajectories.

The fitted weights and reference masks ship with the examples. To retrain on a CPU, use Python 3.11 with NumPy 2.4.3 and PyTorch 2.11.0. No external datasets or images are needed. The script sets fixed seeds and uses one thread. Different numerical libraries or hardware may change fitted parameters. The following commands intentionally replace the generated models and reference masks, then the measurements.

```sh
python -B train.py
node test.mjs --record
```
