# Can several facts share one 4 × 4 grid?

**Yes, at light loads. Interference limits recall as the grid fills.** With width 128, the shared grid retrieved 96/96 reports after eight writes and returned Unknown on all 3,360 empty addresses. At 64 writes it retrieved 681/768 reports and invented 185 answers on 2,688 empty addresses. The isolated 1.1 planes remained exact. The shared store is an experimental control. The public reader still uses isolated planes.

## What shares space?

Each of 16 cells stores one fixed-size matrix with *D* rows and 13 columns. Every write changes this same matrix. A deterministic random code identifies a source, person and field. The code has *D* signs with equal magnitude and unit length. It is regenerated on demand from the key and seed. There is no table of occupied addresses or backup record of written values.

A command injects one of two binary channels per address bit plus one of 13 value channels at the northwest cell. Channel zero means withdrawal. The same four frozen pulse and gate parameters from 1.1 act on the entire packet. All other cells see only their north and west neighbours. The first tick injects the signal. The next six ticks allow it to reach the southeast corner. At each receiving cell, the signs of the arriving address channels reconstruct a unit key *k*. The arriving value channels are *v*, the replacement gate is *g*, and the local matrix is *M*.

~~~text
old = kᵀ M
M ← M + g k (v − old)
~~~

A read projects the southeast matrix onto the requested key. A winning valid value channel above 0.5 supplies the answer. Otherwise the source gives no evidence. Unqualified reads combine all four sources and report Conflict for disagreement. The addressing code, matrix update and readout were designed for this experiment. There was no further training.

For a single address, this update reproduces the isolated latch along the key direction. The maximum discrepancy over all cells and channels after a write, weak pulse, overwrite and withdrawal was below 0.000001. A write was unreadable through tick six and visible on tick seven. Blocking cells 3, 6, 9 and 12 kept a stale city after an attempted edit. Removing the block allowed the change. Clearing the southeast matrix alone removed the answer.

## Capacity and edits

Twelve streams write up to 256 distinct, uniformly shuffled addresses from the 288 possible source, person and field combinations. Each field receives a random valid value. All widths see the same histories. After each load the scorer probes every address separately by source. At 64 facts this gives 768 occupied and 2,688 empty probes. The table shows raw counts. A false report means giving a value on an unwritten source address.

| Store at 64 facts | Persistent bytes | Correct / 768 | False reports / 2,688 | Oldest correct / 12 | Other correct reports lost on edit |
|---|---:|---:|---:|---:|---:|
| Isolated 1.1 | 53,248 | 768 | 0 | 12 | 0/756 |
| Shared 8 | 6,656 | 115 | 1,004 | 0 | 24/115 |
| Shared 16 | 13,312 | 152 | 864 | 0 | 23/152 |
| Shared 32 | 26,624 | 294 | 760 | 0 | 24/294 |
| Shared 64 | 53,248 | 494 | 496 | 1 | 18/493 |
| Shared 128 | 106,496 | 681 | 185 | 10 | 9/671 |
| Shared 256 | 212,992 | 756 | 45 | 12 | 3/744 |

On a copy at each load, the scorer replaces the oldest value and then retracts it. All stores returned the immediate new value and then Unknown on that address in every check. Other records suffered. At width 64 and 64 facts, 18 of 493 previously correct neighbours became wrong after the edit. Nine of those 493 were wrong after the withdrawal. Copies keep the continuing stream independent of these interventions.

A width of *D* costs 832 × *D* persistent bytes for float32 matrices. The original isolated grid allocates 832 bytes per touched address, including retracted addresses. This count excludes transient pulses, Python objects and model parameters. At equal persistent bytes with 64 facts the shared rule lost 274 correct reports. At eight facts the successful width-128 store uses sixteen times the array space of eight isolated planes. These experiments show no storage advantage at comparable accuracy.

### Why errors occur

Changing one key changes the projection at another key in proportion to their dot product. Identical or opposite codes share a direction. With width 8 and seed 120441, S2's city codes for P0 and P10 are identical. Writing Perth for P0 made P10 appear to live there too. Writing Hobart for P10 then moved both reports to Hobart. This deliberately selected example sits outside the scored streams.

Partial overlap also matters. At 64 facts, width 8 had 197 equal or opposite pairs across twelve streams. Width 64 had zero such pairs and still produced 496 false reports. Avoiding exact duplicates alone cannot resolve interference.

## Can a retrieved name select the next address?

The separate chain test generates 48 worlds per depth. It shuffles the facts, supplies a start and field sequence, then follows the grid's returned person at each step. A world passes only if **every person, field, value and contributing source** is correct in five successive states. The initial city changes, a competing source disputes it, the competitor withdraws and the original source withdraws. Source IDs matter because a false report can accidentally agree with a real one.

| Store | Two reads / 48 | Four reads / 48 | Six reads / 48 |
|---|---:|---:|---:|
| Isolated 1.1 | 48 | 48 | 48 |
| Shared 8 | 12 | 0 | 0 |
| Shared 16 | 28 | 11 | 2 |
| Shared 32 | 43 | 41 | 29 |
| Shared 64 | 48 | 48 | 45 |
| Shared 128 | 48 | 48 | 48 |
| Shared 256 | 48 | 48 | 48 |

These paths involve at most seven distinct write addresses. They demonstrate linked retrieval in a lightly occupied grid. They do not test question comprehension or establish an exact capacity. The same streams recur across loads and widths.

## Reproduce

Run `python -B -X utf8 -m eval.shared` from the 1.2 directory with NumPy installed. The [memory rule](shared.py) receives one typed command at a time. The [evaluation](eval/shared.py) keeps the expected answers separately. [Results](results/shared.json) include the seed, input hashes, transit checks, all eight load levels, collision counts, edits, withdrawals and five individual path scores per depth.
