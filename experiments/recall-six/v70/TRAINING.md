# What 250 million more tokens changed

The final writer predicted the reference text better on all five language sets. The relative gains were largest on prose. These tests give the writer the correct preceding text as it predicts each token. They cannot tell us whether it makes a good suggestion or stays on topic after a mistake.

## Reference text

Lower perplexity means the writer assigned higher probability to the reference tokens. Each row compares the same examples and tokenizer. The intervals come from 10,000 paired resamples of the examples within each set. We did one training run, so these intervals exclude variation across runs.

| Evaluation set | Examples | 6.9 | 7.0 | Reduction | 95% interval for reduction |
|---|---:|---:|---:|---:|---:|
| Original chat | 102 | 22.277 | 20.338 | 8.70% | 6.14–11.15% |
| Earlier dialogue | 384 | 4.897 | 4.840 | 1.15% | 0.15–2.15% |
| Additional dialogue | 512 | 5.480 | 5.357 | 2.24% | 1.47–2.98% |
| Cosmopedia | 512 | 24.694 | 16.805 | 31.95% | 31.11–32.79% |
| FineWeb | 512 | 33.919 | 26.551 | 21.72% | 21.15–22.31% |

We reran the packed writers from 6.6 through 7.0 and checked the first four against archived per-example outputs. The original chat protocol excludes one additional example due to length or special tokens. Scores, matched inputs by hash and paired intervals are in `language/` in the evidence archive.

### Sensitivity to training overlap

We removed examples with an exact target match, a 13-token target sequence in a training example or a matching normalised dialogue prompt across the 6.6–7.0 training files. This stricter test keeps the same direction of change in all five sets. It cannot rule out paraphrases, template overlap or early exposure to documents in the same collection.

| Evaluation set | Remaining | 6.9 | 7.0 |
|---|---:|---:|---:|
| Original chat | 102 | 22.277 | 20.338 |
| Earlier dialogue | 293 | 5.556 | 5.438 |
| Additional dialogue | 327 | 6.071 | 5.885 |
| Cosmopedia | 488 | 25.074 | 17.062 |
| FineWeb | 505 | 33.978 | 26.607 |

## The training pass

We continued the project's 249,073,920-parameter ternary writer from the 6.9 master weights. The forward pass uses learned scales for blocks of 128 ternary weights. The packed model also contains eight-bit embeddings and other parameters, so the whole file takes more than 1.58 bits per parameter. The app ships a 62,546,944-byte writer.

| Material | Examples | Context and target tokens | Prediction targets |
|---|---:|---:|---:|
| New sustained-conversation exercises | 130,000 | 13,832,403 | 1,941,944 |
| Filtered local chat | 158,161 | 17,095,055 | 7,163,542 |
| Memory and conversation rehearsal | 219,290 | 15,757,157 | 2,303,365 |
| Filtered Cosmopedia | 908,711 | 121,887,581 | 110,983,049 |
| Filtered FineWeb | 608,885 | 81,427,804 | 74,121,184 |
| **Whole pass** | **2,025,047** | **250,000,000** | **196,513,084** |

The pass includes 401,988 multi-turn examples. Each causal row shifts by one position, so the input tensors contain 247,974,953 real positions. The model sees context but only the target positions contribute to the loss. The budget excludes 3,166,205 padding positions. A separate audit compared every token row and boundary against the training feed and verified the one-pass permutation across 16,368 updates.

Local chat comes from the filtered conversation pool built in 6.9 using the diffusion-chat files. Some examples are distilled. All 158,161 local chat inputs recur when compared with 6.5–6.9 training files. Six have different targets. The new exercises draw from 64 authored scenes and include 28,112 reminders. They have three to five user turns and 12,435 distinct tokenised responses. The most frequent response occurs 1,075 times. A 14-turn test is a substantial increase in length over these exercises.

The prose sampler decodes the local document shards, filters for readable passages and retokenises them using Recall's 4,096-token vocabulary. It avoids joining unrelated fragments. It excludes duplicate prefixes and protects holdout spans. The pool contained 326,702,581 eligible tokens. We drew 203,315,385 of those tokens for the mixed phase.

### How much was repeated?

Compared with training files from 6.5 through 6.9, 377,445 complete examples recur exactly. They account for 32,851,625 tokens, or 13.14% of the pass. No whole example in the new exercises or prose matched a prior example. A broader test counted each token inside any shared stretch of 13 consecutive tokens once. That covered 39,523,736 tokens, including formulaic language, formatting and shared passages. The source collections overlap, so neither figure establishes how many underlying ideas are new. See `reuse.json` for the breakdown.

## Why finish with conversation?

The first phase used 3,614,039 dialogue tokens. The second mixed 231,719,728 tokens of text and dialogue. The last 14,666,233 tokens were dialogue. We scored nine snapshots including 6.9 and the endpoint. At 18.1M tokens dialogue perplexity had risen to 5.563 even as prose improved. The last phase moved dialogue perplexity from 5.464 to 5.357. At the same time Cosmopedia moved from 16.479 to 16.805 and FineWeb from 26.310 to 26.551. This is a within-run observation. A second run continuing the mixed schedule would test whether switching to dialogue was responsible.

Open `Training-7.0.html` to inspect the curves. The additional intent, story and entity diagnostics use generated reference sets, including eight normalised intent prompts shared with recent training. These are development checks. The study always uses the final checkpoint. The three independent conversation comparisons in the [main report](README.md) help separate changes in prediction from changes in the app.

[Reproduction and local data requirements](REPRODUCE.md)
