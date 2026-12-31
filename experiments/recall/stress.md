# What happens if one word moves?

The cellular model got every original probe right. Move the word `Now` from before the name to just after it in the two updates, and the model returned the old colour for **every updated target**. It still answered every unchanged target correctly. Each of the three trained copies made this same split on the same 512 stories.

## Test

These are exploratory variations of the held-out stories in the main benchmark. Each prompt ends at the question mark. We score the most likely next token over the full 32-word vocabulary. The expected answer stays the latest colour for the person asked about. The 15 checkpoints are frozen. Each pair of columns in the table uses the same tokens, with only their order changed.

* **Updates, 50 tokens.** Keep the eight initial statements intact. Compare `Now Mira likes teal .` against `Mira Now likes teal .` for the two updates.
* **Question, 51 tokens.** Leave every statement intact. Compare `Now What does Mira like ?` against `What does Mira like Now ?`.
* **All statements, 58 tokens.** Add `Now` to the initial eight statements too. Compare placing it before each name against placing it after each name. Keep the original question.

Mean percentage correct across training seeds 71, 83 and 97, rounded to two decimal places.

| Model | Original | Updates shifted | Question first | Question last | All before name | All after name |
|---|---:|---:|---:|---:|---:|---:|
| Cellular | 100.00 | 50.00 | 100.00 | 0.00 | 100.00 | 9.44 |
| Transformer | 32.68 | 32.68 | 33.40 | 33.33 | 33.33 | 33.33 |
| GRU | 30.53 | 26.24 | 24.87 | 12.30 | 28.32 | 21.09 |
| Transformer with offset | 78.39 | 42.77 | 78.12 | 23.96 | 77.60 | 15.82 |
| Cellular with neutral routing | 48.89 | 21.94 | 49.15 | 0.00 | 49.02 | 20.31 |

The model normally sees the person's name two tokens before the colour and two tokens before the question mark. Inserting a word in either gap moves that name outside the two local updates used to decide which memory column to write or read. With `Now` just before the question mark, all three cellular checkpoints predicted `likes` or `prefers` on all 512 questions.

The result shows dependence on this particular wording. Word order changes both the distance to the name and which tokens appear side by side. The test cannot separate those effects. Training used a narrow grammar with the exact token `Now` at the start of updates only. These variations reuse the original sample and should be interpreted as paired diagnostics.

## Reproduce

From the project root with the checkpoints restored into `runs`, run

```sh
python -B experiments/recall/stress.py --runs runs --out results
```

The script checks every original hit count against the bundled `measurements.csv` before writing `results/stress.csv`. For freshly trained runs, point `--measurements` at the corresponding output of `evaluate.py`. Each CSV row covers one model, training seed and prompt variant. Accuracy is a fraction. Counts include 256 updated and 256 unchanged targets. The `stale` column counts old colours predicted for updated targets and `verbs` counts predictions of `likes` or `prefers` across all targets.
