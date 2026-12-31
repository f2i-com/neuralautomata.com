# How much repair does one answer need?

With half of the cells erased, waiting for a confident guess took 0.95 rounds of copying on average. Filling every reachable cell took 3.61 rounds. Both policies reached 91.54% recall. The first policy asked the question almost twice per story and left an average of 23.30 cells missing, compared with 2.29 after full repair. A lower count of copy rounds alone cannot establish a speed advantage or show how well the next question would fare.

## Protocol

This test reuses the 512 held-out stories, three trained cellular models, scatter masks and cleared short context from `lesions.py`. The same story and mask are shared across policies and training seeds. Every prediction runs the six question tokens on temporary state. Only neighbour copying affects the cells used by later attempts. We score the most likely next token among all 32 choices.

* **None** asks once with the damaged memory.
* **Adaptive** asks once, then stops if any token has softmax probability at least 0.90. Otherwise it tries one synchronous copy round, preferring the younger available neighbour within each column. It asks again only after filling at least one cell. It stops when there is no donor or after four successful rounds. This threshold is a hand-written decision rule.
* **Full** performs up to four copy rounds, stopping when nothing else can be filled. It asks once at the end.

## Measurements

Each entry gives the mean in the order **none / adaptive / full**. Accuracy uses all 512 stories per seed. Stale answers are predictions of the original colour among the 256 changed targets per seed.

| Cells lost | Accuracy | Stale answers | Copy rounds | Question passes |
|---|---|---|---|---|
| 0% | 100.00% / 100.00% / 100.00% | 0.00% / 0.00% / 0.00% | 0.00 / 0.00 / 0.00 | 1.00 / 1.00 / 1.00 |
| 25% | 75.85% / 98.63% / 98.63% | 1.69% / 2.73% / 2.73% | 0.00 / 0.35 / 2.38 | 1.00 / 1.35 / 1.00 |
| 50% | 50.85% / 91.54% / 91.54% | 3.39% / 11.46% / 11.46% | 0.00 / 0.95 / 3.61 | 1.00 / 1.95 / 1.00 |
| 75% | 30.14% / 67.25% / 67.25% | 5.47% / 17.32% / 17.32% | 0.00 / 2.06 / 3.90 | 1.00 / 3.06 / 1.00 |
| 100% | 8.20% / 8.20% / 8.20% | 8.20% / 8.20% / 8.20% | 0.00 / 0.00 / 0.00 | 1.00 / 1.00 / 1.00 |

At 50% loss the adaptive policy used zero, one, two, three or four copy rounds on 717, 423, 216, 111 and 69 trials respectively. Among the 1,536 predictions over three seeds, 87 were wrong despite a score of at least 0.90. Copying can preserve an obsolete preference. The threshold measures the strength of a prediction without checking its freshness.

## Reproduce

From the project root with restored checkpoints in `runs`, run

```sh
python -B experiments/recall/adaptive.py --runs runs --out results
```

The script checks all 30 no-repair and full-repair rows against `lesions.csv` and writes 45 rows to `results/adaptive.csv`. For a new training run, supply the corresponding file with `--lesions results/lesions.csv`. Rates are fractions. The columns `rounds_0` through `rounds_4` count stories at each number of successful copy rounds.
