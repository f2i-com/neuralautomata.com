# Did the new decoder lose any earlier questions?

**The expanded 1.2 reader retained every successful 1.1 pair and trace.** It reproduced all 600 intended plans. With the original pilot's predicted writes, both readers scored 583/600 paired answers and 2,962/3,000 complete paths. There were no changes in which worlds passed.

An earlier 1.2 reader had a substantial regression. The `pooled-11` checkpoint produced no valid plan for all 150 archived questions beginning “By the way,” and had the correct plan for every other question. This cost 147 previously correct pairs and 743 paths. The expanded reader recovered them. This comparison uses familiar constructed questions, so recovery here gives no estimate for new phrasing.

| Question reader | Exact plans / 600 | Answer pairs / 600 | Path pairs / 600 | All paths / 3,000 |
|---|---:|---:|---:|---:|
| 1.0 pilot on exact memory | 298 | 288 | 288 | 1,467 |
| 1.1 extended-11 | 600 | 583 | 583 | 2,962 |
| 1.2 pooled-11 | 450 | 436 | 436 | 2,219 |
| 1.2 pooled_multi-11 | 600 | 583 | 583 | 2,962 |
| Supplied plan | 600 | 583 | 583 | 2,962 |

The original 1.0 cellular output scored 0/600 pairs and 100/3,000 full paths. The table uses the same frozen 1.1 grid for all replays. For every replay its paths agreed with an exact store, including contributing sources. This comparison leaves the relative benefit of cellular propagation unresolved.

## How the replay works

The [archive](fixtures/old.jsonl.gz) contains the 1.0 pilot's actual statement predictions, including omitted and mistaken writes. Each reader sees just the question and the name registry once per world. Each of the five branches starts with a fresh store and replays its own archived events. The [scorer](eval/history.py) independently reconstructs the original worlds, checks every transcript, expected path and event comparison, and verifies the original exact-store state hashes. Corrected writes never enter the replay.

A pair requires both the original city and the edited city to be correct. A path checks every requested person, field, returned value and total length. The full path score also includes erased, disputed and distractor branches. Each of the six depths contributes 100 worlds and 500 branch paths. An absent plan counts as Unknown under the archived final-answer rule. For example, the early pooled reader got 600/600 erased answers but only 450/600 erased paths. Matching the final word can hide skipped reads.

| Depth | 1.1 and expanded 1.2 pairs | Earlier pooled pairs | 1.1 and expanded 1.2 paths | Earlier pooled paths |
|---:|---:|---:|---:|---:|
| 1 | 96 | 72 | 492 | 368 |
| 2 | 95 | 72 | 488 | 369 |
| 3 | 99 | 74 | 497 | 372 |
| 4 | 98 | 73 | 495 | 370 |
| 5 | 97 | 72 | 494 | 369 |
| 6 | 98 | 73 | 496 | 371 |

The pilot's predicted operations differed from the reference in 53 of 3,000 branches. Even with a supplied correct plan, the same 17 pairs failed. Both 1.1 and the expanded reader returned all five paths correctly in 582/600 worlds.

Run `python -B -X utf8 -m eval.history` from this experiment directory. The [results](results/history.json) include input hashes, branch and depth counts, every plan mismatch and individual gains and losses relative to 1.1.
