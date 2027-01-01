# Which relation disappears on the fourth read?

**The 1.0 pilot produced the same shortened plan on all 100 four-read questions.** Both 10M checkpoints did so on 95. The 1.1 extended-11 planner recovered all 100 complete plans on these same prompts. These 1.0 test cases informed 1.1 development, so this is a regression check. It does not establish performance on new wording.

## Match the entire plan

Each reference starts at a registered person and reads three relationships A, B and C followed by city. A shortened match requires the correct start and exactly A, C, city in order. When B repeats a neighbour, this output alone cannot tell which occurrence disappeared. The 48 cases where B differs from both neighbours resolve this ambiguity. In 26 of these all three relationships differ. Each question counts once across its five memory variants.

| Checkpoint | Complete /100 | Shortened /100 | Shortened when B is unique /48 | Shortened when all differ /26 | Correct pairs with supplied plan /600 |
|---|---:|---:|---:|---:|---:|
| 1.0 pilot 1M swapped | 0 | 100 | 48 | 26 | 583 |
| 1.0 main 1M raw | 8 | 40 | 1 | 1 | 600 |
| 1.0 main 1M swapped | 0 | 84 | 43 | 25 | 600 |
| 1.0 main 10M raw | 0 | 95 | 45 | 26 | 600 |
| 1.0 main 10M swapped | 0 | 95 | 45 | 26 | 600 |
| 1.1 extended-11 | 100 | 0 | 0 | 0 | — |

The last column isolates the earlier statement decoders. For each 1.0 checkpoint we replay its own predicted writes in an exact store with the supplied correct plan. A world earns one point when both the original and edited answers are correct. This column spans all six depths. All four main checkpoints reached 600/600, so their predicted writes sufficed for these questions. The test bypasses the learned grid. The [paired regression](REGRESSION.md) evaluates the new planner with both stores on the pilot’s predicted writes.

## How much city signal reached the far corner?

We varied city alone in a single write for each of 4 sources and 12 people. After seven ticks and before any read, we compared each of three alternative cities with Perth at the same address. The 1.0 archive records each corner’s largest absolute channel difference. The final column uses a new CPU replay of the five frozen 1.0 checkpoints. It divides the near corner’s mean absolute difference by the far corner’s mean over 4,608 comparisons per corner (48 addresses × 3 alternatives × 32 channels).

| 1.0 checkpoint | Near peak | Far peak | Near / far peaks | Near / far means |
|---|---:|---:|---:|---:|
| Pilot 1M swapped | 3.68e-4 | 7.45e-9 | 49,385.5× | 61,229× |
| Main 1M raw | 6.66e-5 | 7.45e-9 | 8,937× | 44,461× |
| Main 1M swapped | 4.03e-5 | 1.49e-8 | 2,702.5× | 20,254× |
| Main 10M raw | 2.88e-5 | 7.45e-9 | 3,861× | 12,846× |
| Main 10M swapped | 9.28e-6 | 1.49e-8 | 622.5× | 4,229× |

The arithmetic mean of the five peak ratios was 13,101.7×, with a maximum of 49,385.5×. Across the four main checkpoints alone it was 4,030.75×, with a maximum of 8,937×. Each corner’s maximum can come from a different channel or address. Far-corner differences are small enough to be sensitive to FP32 rounding. The ratios describe signal magnitude. They cannot establish how much information a decoder can recover or explain which plan it emits.

## Reproduce

From the Language NCA 1.1 directory run `python -B -X utf8 -m eval.middle_audit`. The [script](eval/middle_audit.py) rebuilds the reference worlds, scores the [archived predictions and measurements](results/middle-audit-evidence.json.gz), and runs extended-11 on the identical questions and registries. The [result](results/middle-audit.json) includes matched world IDs, the 1.1 predictions and unrounded measurements.

With the adjacent 1.0 results and all five local `runs/<checkpoint>/phase4.pt` files available, append `--full-archive` to verify archived inputs and hashes and repeat the CPU measurements. The script prints the fresh CPU values separately because rounding can vary by machine. The saved summary uses the bundled measurements.
