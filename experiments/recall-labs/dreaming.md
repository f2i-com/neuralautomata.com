# Recall • Dreaming

[Zipp lab](https://neuralautomata.com/experiments/recall-dreaming/) · [SoftN](https://neuralautomata.com/softn/#recall-dreaming)

Can replay save a recent edit without introducing an invented fact? Try seed 3, 50% scattered damage **after** replay. Take one step. The recombined branch writes Mira’s pears into Jude’s memory. Ask which answers changed, then switch damage to **before** replay.

## How it works

Four people have preferences. Mira first likes lime, then changes to pears. We stop just before the four quiet steps that usually protect that change. At this point, only the youngest cell holds the new answer. Recall 4 uses the seed 71 checkpoint with fixed weights throughout.

The player copies all 320 cells, the damage mask, revisions and validity flags into five isolated branches. It reads the starting memories on a temporary repaired copy. The eligible pool contains only current neural predictions with unique routes and a majority score for both the address and the value. Disputed or undecodable traces are excluded. The pool is frozen before replay. A synthetic fact cannot become its own evidence.

| Branch | Action |
| --- | --- |
| No replay | Leave the initial cells alone. |
| Sleep only | Copy current heads into older positions in four quiet steps, once. |
| Exact | Write each decoded preference back to its own person. |
| Recombined | Rotate preferences by a nonzero offset among eligible people. |
| Shuffled | Randomly permute eligible values. A person can retain their own value. |

Each replay branch visits the same seeded order of people once per pass. A singleton can only replay itself. An empty pool makes no statements. Each write uses the same five tokens and four quiet steps as a protected Recall 4 statement. This protection can help other routes too. No replay and Sleep are lower-cost controls.

For damage **before** replay, erasure precedes the pool read. For damage **after** replay, every inspection applies the same mask to a new copy of each branch. Inspection runs up to four rounds of current-only neighbour repair on temporary cells, then asks four separate named questions through the network. Losing every current copy withholds the answer. Ground truth is used only for scoring. The sandbox has no interface for importing or exporting personal memories. Reset, cancellation and disposal discard synthetic writes.

## Findings

We ran one fixed story with mask and replay seeds 1–32. Each row here covers four questions per seed, with half the cells erased at random after four replay events.

| Branch | Correct edits / 32 | Other facts correct / 96 | Unavailable | Invented answers |
| --- | ---: | ---: | ---: | ---: |
| No replay | 22 | 96 | 10 | 0 |
| Sleep only | 31 | 96 | 1 | 0 |
| Exact | 31 | 96 | 1 | 0 |
| Recombined | 0 | 0 | 1 | 127 |
| Shuffled | 8 | 17 | 1 | 102 |

Exact replay matched Sleep at 4, 16 and 64 events. After damage had already occurred, both returned the same 118 correct answers as no replay. With half the entire columns gone, each of those three branches returned 65 correct answers out of 128. Every recombined intrusion in the table scored at least 90% in the network. A high score can reflect a confidently stored invention. Recombination deliberately inserts incorrect pairings in this stress test. These rates cannot estimate how often a free-running system might invent a fact.

## Reproduce

Run in the repository or the unpacked research kit with Node 24.

```sh
node experiments/recall-labs/dreaming-test.mjs
node experiments/recall-labs/dreaming-measure.mjs
```

The first command checks portable JavaScript, Zipp WebAssembly and Zipp CPU JavaScript. It tests equal initial states, repeatability, isolated source cells, empty and single-trace pools, disputed readings, resets and a cancellation during a write. The second command recalculates [100 summaries](dreaming.csv) and [3,200 branch readings](dreaming-trials.csv) and checks them against the files. Add `--write` to replace both and regenerate [timings](dreaming-times.csv).

Each summary sums 32 seeds except for `state_bytes`, which is per branch. In the trial file reads 0–3 refer to Mira, Niko, Lena and Jude. An intrusion requires an incorrect neural answer previously generated only by that branch. The obsolete lime answer counts separately as stale. High errors are incorrect released predictions scoring at least 0.9. Token counts cover replay statements, and copy counts cover explicit repair and quiet shifts during replay. The model’s internal token shifts are included in token execution. The common setup and temporary scoring reads are excluded from both counts.

The 63,616 bytes per branch cover persistent float32 cells, masks and revision arrays. We exclude shared weights, scratch space, counters, spelling tables and scoring metadata. Median portable replay time on a Ryzen 9 9950X3D with Node 24.19 was 1.26 ms for four exact writes vs 0.025 ms for one Sleep cycle under the table settings. Wall-clock times vary with hardware and load.
