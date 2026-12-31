# Can a clock protect a noisy memory?

A ring of eight cells holds one byte. Each cell copies a neighbour or holds its current bit, according to the clock. Four rings per trial give each arm 32 persistent memory bits. The two arms receive identical cues and noise draws. The fast clock transfers on every tick. A clock with period four holds on ticks one to three, transfers on tick four and repeats.

The comparison uses the same 256 sets of four distinct cues as [Memory swap](../swap/README.md), seeds 10,001 through 10,256. A reader uses the number of completed transfers modulo eight to undo the rotation. The score is the fraction of 1,024 decoded bytes with all eight original bits intact. Only the write uses the supplied cue values. The experimenter retains a separate copy for scoring. These rules are hand-designed and have no learned weights.

## Try it

Select a slow period of four, a flip probability of 1/512, and 128 units on the comparison axis. Vary what counts as an exposure and what stays equal across the two arms.

| Hold equal | When faults occur | Fast correct | Slow correct | Slow ticks | Slow transfers |
| --- | --- | ---: | ---: | ---: | ---: |
| 128 ticks | At each transfer | 163 | 629 | 128 | 32 |
| 128 transfers | At each transfer | 163 | 163 | 512 | 128 |
| 128 ticks | Every tick | 163 | 163 | 128 | 32 |
| 128 transfers | Every tick | 163 | 11 | 512 | 128 |

At equal elapsed time with transfer noise, the slow clock has a higher score because it has exposed each bit to only a quarter as many transfers. Match the number of transfers and the difference disappears. With elapsed-time noise, waiting itself carries a cost. The slower clock fares worse when it must finish the same number of transfers.

Every bit may flip independently at each exposure. A later flip can reverse an earlier error. For example, when time is held at 128 ticks with transfer noise, 481 bytes match only on the slow clock but 15 match only on the fast one. Comparing aggregate scores alone hides these reversals.

## What the comparison controls

* **Shared cue and fault sequences.** A disturbance at exposure n acts on the same original logical bit in both arms. The physical cell that carries that bit can differ between rings. Pairing the draws removes sampling noise from equal-exposure comparisons. Identical answers under identical exposure counts are an intended control.
* **Per-transfer faults.** The clock can hold state without risk. A bit can flip only after an actual neighbour copy.
* **Per-tick faults.** A bit can flip after every tick, including a tick when the cell holds. With comparisons aligned to transfers, the slow arm may experience up to eight exposures between samples.
* **No faults.** Both readers are exact through every tested delay and clock setting. The clock affects when bits move. The reader receives the appropriate phase in both arms.

This compares a fixed set of local copy rules. It cannot establish that learning a slow clock improves memory, that all real disturbances follow either model, or that a slower update preserves task throughput. The timing cost matters whenever the stored value also needs to travel.

## Analytical check

At flip probability p and n exposures, a bit is right when it has flipped an even number of times. Its probability of being right is (1 + (1 − 2p)ⁿ) / 2. Raise this probability to the eighth power for exact byte recall. At p = 1/512, the predicted rates at 32, 128 and 512 exposures are 61.55%, 17.28% and 1.07%. The observed rates are 61.43%, 15.92% and 1.07%. The 256 cue sets are reused at every tested delay.

## Reproduce

Run `node experiments/clock/test.mjs` from the repository root. It regenerates the fault schedule in memory, compares samples with the separate Memory swap implementation, checks the ZIPP graph against portable JavaScript on both backends and verifies the [CSV](measurements.csv). Add `--record` to rebuild `schedule.json` and the CSV. The checked sweep uses WebAssembly. A separate CPU JavaScript run tests all four clock and noise pairings at period eight and probability 1/512.

The table has 288 rows. It crosses three slow periods, four flip probabilities, two ways of matching the clocks, two sources of noise and six checkpoints. A zero flip denominator means no noise. The exposure counts measure opportunities, even at zero probability. The final four columns partition all 1,024 queries into both correct, only fast correct, only slow correct and both wrong.

The ZIPP graph rotates or holds every ring using an indexed gather. Squaring the difference between a bit and its binary fault flag implements a flip. A second gather aligns the readout. Matrix products pack the eight binary values into raw and decoded bytes. The SoftN path uses bytewise rotations and XOR, with the same schedule.

`schedule.mjs` derives sparse disturbances directly from the original seeded trial generator. Each of 1,024 exposure records contains Base64-encoded little-endian 16-bit words. The low 13 bits select one of 8,192 logical bits. Higher bits identify the nested flip thresholds of 1/128, 1/512 and 1/2,048. Each record stores only candidates at the largest rate and contains no cue values or answers. The engine combines consecutive disturbances by XOR between observations. The schedule avoids drawing millions of unused random numbers in the mobile sandbox.

## Engine example

```js
import {clock} from './experiments/clock/index.mjs';

const m = await clock(null); // Alternatively inject a prepared ZIPP runtime.
m.reset({period:4, noise:'transfer', match:'time', denominator:512});
for (let i=0; i<128; i++) await m.step();
console.log(m.fast.correct, m.slow.correct); // 163 and 629
m.dispose();
```

Use `time` or `transfer` independently for `match` and `noise`. The available slow periods are 2, 4 and 8. The horizon is 128 matched samples. Both arm objects expose elapsed ticks, completed transfers, bit exposure counts, exact byte counts, incorrect bit counts, raw and decoded bytes and score history.
