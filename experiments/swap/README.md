# Swap two memories

Which part of a memory ties a stored value to a location? Four quadrants each see a different eight-bit value, displayed as a mirrored glyph. We take the cues away and swap the top two spatial read requests. If the responses follow the swap while the bottom pair stay put, the spatial addresses are controlling recall.

This is a hand-designed cellular memory experiment. Its rules and readout contain no trained weights. The experiment tests known mechanisms before asking whether a trained model can develop similar behaviour.

## Try it

Use the local strategy without noise. Both the local and shared strategies recover all four cues with ordinary reads. Swap the top two addresses. The local version still has the correct four values in storage, but it delivers two to the wrong places. Restoring the requests immediately fixes the two answers. Repeat with shared memory. Its decoder selects by reader identity, so changing spatial requests has no effect.

Try noisy relays with seed 18. At step eight, ordinary reads recover three of four cues locally and one of four in the shared strategy. The difference varies by seed. The aggregated trials below use a separate range of seeds.

## How it works

Every strategy has the same budget of four eight-cell rings. Each ring holds one byte. Every step, each cell simultaneously copies its anticlockwise neighbour. This local rule rotates every byte by one bit. The reader knows the clock phase modulo eight and compensates for the rotation. The four initial cues, kept separately for display and scoring, never re-enter the update or readout after the write. Readout makes no changes to storage, consumes no random draws and cannot influence later steps.

| Strategy | Initial write | Read |
| --- | --- | --- |
| Local | One value per quadrant, stored in its own ring | Read the requested ring |
| Shared | Each ring receives the bitwise XOR of the other three values | Each reader takes the XOR of the three rings other than its own, using reader identity |
| Fixed | All four writes target the first ring, in a seeded random order | Every reader sees the same last write |
| None | Leave all four rings empty | Return zero, the reserved blank |

In the shared code, applying the same mixing rule twice gives back the original four bytes. Each desired byte occurs three times in the corresponding read and each other byte occurs twice. XOR cancels the pairs. This spreads each value across three rings with no extra bits. It adds no error correction.

A shared read uses a fixed identity key. The intervention exchanges spatial requests only, leaving identity keys unaltered. The shared control therefore deliberately ignores the intervention. Swapping the identity keys instead could redirect those reads too. Likewise a fixed write leaves three slots unused. Its 25% score follows from its access rule and four distinct inputs. Other access rules can use the same capacity more effectively.

## Measurements

The [measurements](measurements.csv) cover 256 paired trials, seeds 10,001 through 10,256. Each trial draws four distinct nonzero bytes without replacement. The generator uses separate streams for cues, write order and faults. The same trial seed gives identical cues and physical fault locations across strategies. Delays sample a single trajectory, with normal and swapped reads taken from the same state. The blank control keeps no information, so its outputs stay zero and only the clean row is reported.

Clean local recall is 100% at every delay. Swapping the two top requests reduces exact recall to 50% at every delay because exactly those two answers change places in all 256 trials. Shared recall stays at 100%, fixed stays at 25% and blank stays at 0%. On fixed clean trials, the north-west, north-east, south-west and south-east quadrants match on 61, 55, 68 and 72 trials respectively, depending on write order.

For the noisy condition, each bit flips independently with probability 1/512 after each copy. The table shows ordinary reads. A query counts as correct only if all eight bits match the original cue for the requesting quadrant.

| Elapsed steps | Local | Shared | Fixed |
| --- | ---: | ---: | ---: |
| 1 | 1,005 / 1,024 | 971 / 1,024 | 251 / 1,024 |
| 8 | 900 / 1,024 | 692 / 1,024 | 218 / 1,024 |
| 32 | 629 / 1,024 | 268 / 1,024 | 142 / 1,024 |
| 128 | 163 / 1,024 | 13 / 1,024 | 41 / 1,024 |

The final CSV column counts full trials where both top answers exchange places and both bottom answers retain the original values. The four directional columns instead compare each answer with its own original cue. The 1,024 individual answers in each condition are clustered within 256 trials. The shared readouts in particular can fail together.

### A check on the noise model

One physical bit flip changes one local answer or three shared answers. For independent bit flips with probability p, a sequence of n transmissions ends with its original sign when the total number of flips is even. The probability is (1 + (1 − 2p)ⁿ) / 2. Raise this probability to the eighth power to predict an exact byte. For t elapsed steps, n = t for local and n = 3t for the shared code. At 32 steps this predicts 61.55% and 25.60%, close to the measured 61.43% and 26.17%. This comparison is specific to the chosen parity code and independent noise model.

## Reproduce

From the site root, run `node experiments/swap/test.mjs`. Add `--record` to regenerate the CSV from the ZIPP WebAssembly backend. The tests compare all six address pairs and all 128 steps on a set of clean and noisy trials against a separate bytewise implementation using both ZIPP backends. They also check that all 256 byte glyphs are distinct.

The ZIPP graph uses a neighbour gather to advance the rings, squared binary differences to apply flips, a second gather to align the readout, and a routing matrix to select rows. A fixed two-ReLU function turns each sum from 0 through 3 into parity. The portable path uses JavaScript shifts and bitwise XOR.

```js
import { swap } from './experiments/swap/index.mjs';

const model = await swap(null); // Or pass an initialised ZIPP runtime.
await model.reset({ seed: 18, mode: 'local', noise: false });
for (let i = 0; i < 8; i++) await model.step();
const normal = model.answers;
const redirected = await model.read([0, 1]);
const restored = await model.read();
model.dispose();
```

The read selection persists across subsequent steps until reset or another read. Quadrants are numbered 0–3 in row-major order. The renderer can inspect `cues`, `slots`, `answers`, `matches`, `order` and `tick`. The `glyph(byte)` function returns a flattened 9 × 9 display mask.
