# Recall 6 evidence selector

This optional diagnostic trains a turn selector and a reply ranker. It never trains the packed writer. No selector weights, training conversations or test answers are needed by the player.

## Running locally

Use the project’s Node 22.12+ environment, Python 3.11 with PyTorch, NumPy and Hugging Face tokenizers. The full run used NumPy 2.4.3 and tokenizers 0.22.2. The CPU run needs only these packages, the checkout and the released packed files. No model download or cloud account is used. From the repository root run

```sh
npm ci
python -B experiments/recall-six/selector/test_selector.py
npm run train:recall-six -- --smoke
npm run train:recall-six -- --full
```

The default device is CPU. To run on a particular CUDA device in a separate results directory use

```sh
npm run train:recall-six -- --full --device cuda:1 --out ../recall6-work/selector/full
```

Smoke uses 96 training pairs, 24 development pairs, the shared 12-pair development fixture, two epochs and seed 17. Full uses 8,000 training pairs, 800 development pairs and the six-family, 600-pair hidden fixture. Running again with the same command resumes at the last saved epoch and complete writer batch. Default directories are `checks/selector/{smoke,full}`. Pass `--stage prepare` for the split and manifest alone, or `--stage fit` to train without running the writer. Keep each run in a dedicated directory. Use a fresh one if the protocol, environment or device changes. Removing that run directory discards only its local data and weights.

## Protocol

1. `worlds.py` tags structural events before choosing any English. Interventions change the value, speaker, request order or role. Alternatives include a superseded value, a competing speaker, swapped roles and denials. Candidate order is randomized once per pair. After reset the two sides share visible distractors and have opposite hidden targets. The only correct evidence label there is the empty set. Only the candidate objective sees the balanced latent targets, so it cannot resolve both reset sides from their identical inputs.
2. The train and development worlds use disjoint names and sentence banks. The full fixture is generated independently by `../eval/fixtures.mjs`. Cross-split checks include original, normalized and delexicalized conversations plus delexicalized word-trigram Jaccard similarity of at least 0.8. Checks run before and after windowing. They reject the run on an overlap. Separate labels never enter the inference window. The complete visible suffix has at most 12 exchanges and shares the 160-token input with the question and a reserve of up to 48 tokens. If truncation removes any required support, the selector label becomes no evidence.
3. A 64-wide shared encoder hashes word and punctuation tokens into 2,048 embedding buckets. It combines token position and immediate neighbours inside marked exchanges. A small network scores the question against each visible turn and a learned none option. Its features include turn position, recency and query word coverage. A softmax over the logits pools the vectors for the differentiable reply scorer. Candidates are encoded separately, after evidence scoring.
4. Each pair stays together throughout training. Both arms use AdamW at 0.001 for 10 epochs of 250 updates with 32 pairs per batch. The matched seeds are 17, 29 and 43. The reply arm minimizes candidate cross-entropy. The joint arm adds 0.5 times the mean binary cross-entropy over valid slots, including none. Both losses are logged for both arms. Checkpoint selection maximizes strict both-side candidate wins on development worlds, breaking ties by lower development reply loss and then earlier epoch. No test score selects the checkpoint. Saved parameter and permutation hashes verify matching.
5. A learned selector abstains if none ties or wins. Otherwise it takes turns above the midpoint of best and none, in descending score order with recent ties. Recency takes newest first. Overlap ranks by distinct question words shared with each user turn, with recent ties. Each skips exchanges that cannot fit. The separately labelled gold diagnostic omits an entire over-budget proof. All methods restore chronological order and pass at most 48 BPE tokens of complete exchanges including roles to the same released formatter, followed by the unchanged question. The greedy writer has a fresh cache per row and a 96-token limit. Its only inputs are row identifiers for joining and token IDs for inference.
6. The shared grader counts a factual pair only when both raw generations pass. Pending reviews fail the lower bound and may pass the sensitivity upper bound. Intent is pending human review. Turn precision and recall are micro ratios, while exact match includes empty sets. The additional offline rank measure tests the selector's own reply head after generation. It has no bearing on packed-writer likelihood. Exploratory 95% intervals resample 10,000 independent world sets with replacement, keeping matched sides and seeds together. Means average seeds within a world.

## Outputs and checks

- `manifest.json`, `diagnostic.json` and `fixtures/split.json` record fixed settings, split checks and hashes. `train`, `dev`, `test` each have separate JSONL cases, labels and allowed windows.
- Each arm and seed has a human-readable epoch log and a local PyTorch checkpoint containing the latest model, optimizer and best model. The next permutation is a deterministic function of epoch and seed. The CPU tests interrupt a write and compare the recovered parameters and losses with uninterrupted training.
- The opt-in local `selector.mjs` reader exposes `createSelector(bytes)(question, history)`. Its logits start with none. `select(scores, costs, cap)` returns chronological zero-based window indices. The binary contains only FP32 evidence parameters. Every reference score must agree within 0.0001 and every selected set must match before a temporary binary is promoted. `parity.json` records drift, decisions and hashes.
- `predictions.jsonl`, `gold.jsonl` store turn indices, costs, dropped counts and writer IDs. Add the dropped count to an index to recover its original turn ID. `writer.jsonl` contains the exact candidate-free requests and `generated.jsonl` has raw text, output IDs, status and amortized batch latency. `oracle.jsonl` contains gold source indices only.
- `scored.jsonl`, `offline-rank.jsonl` and `results.json` give per-side records, offline ranking scores and grouped estimates. `pending-review.jsonl` is shuffled and blind to treatment and answer labels. Keep its key separate.

## Recorded full run

All 10,800 greedy generations completed with nonempty replies on one NVIDIA GeForce RTX 5090 using CUDA device 1, Python 3.11.6 and PyTorch 2.11.0+cu128. Both arms had 168,641 parameters and trained through epoch 10. In seed order 17, 29, 43 the selected epochs were 3, 3, 2 for reply only and 5, 7, 5 for joint. All six JS exports passed 7,200 decisions across 31,992 logits, with maximum absolute drift 0.00000263. Each local binary uses 624,904 bytes.

**Adding evidence supervision improved exact turn selection but did not establish a raw-answer gain.** On all 600 worlds, exact set match increased by 23.06 percentage points (95% paired interval 20.25 to 25.86). On the 500 factual worlds, the change in strict both-side raw accuracy was +1.20 points (−0.20 to +2.60). Restricting the comparison to the 400 visible factual worlds gave 8.33% joint and 6.83% reply only (+1.50 points, −0.25 to +3.25). None of the methods passed a reset pair. Even a perfect selector cannot recover invisible facts. The selector’s separate offline candidate head did worse under joint training on the 600 worlds, falling from 7.72% to 4.28% both-side wins (−3.44 points, −4.94 to −2.06). Keep the selector opt-in.

| Method | Turn precision | Turn recall | Exact side sets | Mean BPE cost | Raw pair passes | If all pending pass |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Reply only | 43.42% | 65.88% | 395 / 3,600 | 35.06 | 82 / 1,500 | 161 / 1,500 |
| Joint | 58.41% | 63.96% | 1,225 / 3,600 | 24.73 | 100 / 1,500 | 166 / 1,500 |
| Recency | 40.19% | 68.75% | 0 / 1,200 | 37.65 | 6 / 500 | 8 / 500 |
| Word overlap | 54.51% | 86.11% | 200 / 1,200 | 37.31 | 21 / 500 | 50 / 500 |
| Gold diagnostic | 100% | 92.08% | 1,162 / 1,200 | 20.02 | 43 / 500 | 70 / 500 |

The learned rows count three matched seeds. The interval calculation preserves each world as one unit. Recency and overlap fill the budget whenever another complete exchange fits, which penalizes them on exact set match. Their inclusion of unnecessary turns can reduce precision even when they retrieve every needed turn. A complete gold proof exceeded the 48-token budget on 38 sides. Another 200 reset sides had empty gold support. The 108 shortened test histories preserved every labelled dependency. The comparison is synthetic, and differences in template generalization and number of selected turns matter. The 2,421 pending reviews across all methods include 1,800 intent replies, which are excluded from raw factual scoring. No human ratings have been inferred.

The CPU smoke and CUDA full commands both passed resume checks. The resumed full summary was byte-identical. Its SHA-256 is `dc791c2eaf748bbedb9df1a891534314fff89a66788d098383d3e00fd1f52169`. The local raw generation file hash is `570386ff40d2bcb04933c1732c560b300b83c6fe1e912a8d18c2d0aa6b0eed02`. New runs can differ in timing and floating-point decisions across hardware.
