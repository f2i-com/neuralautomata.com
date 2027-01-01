# What counted toward 400 million tokens?

Recall 7.1 continues the 249,073,920-parameter writer behind 7.0. We increased the budget by 60% from the previous 250 million. Together those two rounds account for **650 million token presentations**. Some data appear in both rounds. This is a training volume, not a vocabulary size or a count of unique text.

## Where the material came from

| Source | Examples | Tokens | Prediction targets |
|---|---:|---:|---:|
| New scripted conversations | 709,239 | 102,042,342 | 7,631,003 |
| Additional local chat | 24,280 | 2,782,722 | 1,015,278 |
| Local reading questions | 8,058 | 1,033,587 | 241,239 |
| Rehearsal from earlier training | 435,852 | 39,065,302 | 10,337,914 |
| Filtered Cosmopedia | 538,179 | 72,177,306 | 65,719,158 |
| Filtered FineWeb | 369,986 | 49,492,714 | 45,052,882 |
| Filtered PG-19 | 897,119 | 133,406,027 | 122,640,599 |
| **Total** | **2,982,713** | **400,000,000** | **252,638,073** |

The count includes each retained prompt, reply, role marker and end token. To predict the next token we shift each sequence by one. That leaves **397,017,287 input positions** before padding. The loss uses only the target positions. The 4,597,199 padding positions contribute to neither count. The training order contains every retained row once. There are 1,051,154 rows with multiple user turns.

Most of the prediction targets are prose. A chat with several previous exchanges gives the model many context tokens but only one reply to predict. This distinction matters when asking what another 400M tokens might buy. Only 19,225,434 positions train it to answer in dialogue or reading tasks.

The additional conversations and reading pairs came from the local `diffusion-chat/data` training files, including some distilled replies. We checked complete chat pairs and required reading answers to occur in their passages. The FineWeb and Cosmopedia text came from the unused portion of an earlier filtered pool. The PG-19 text came from the first twelve hash-checked training shards of the local `scale-data` collection. We sampled non-overlapping passages with signs of speech or questions and excluded many headings, markup, lists and archaic expressions. Fiction can teach a style quite different from a modern conversation. No evaluation or validation shards were added to the books sample. The filters are imperfect.

## Teaching a conversation in short pieces

We generated 1,800 scripts for each length from 10 to 30 turns, giving 37,800 scripts across 88 scenarios. A typical conversation introduces an activity, names and renames a project, leaves for a different topic, returns and asks for advice. Each lesson uses only earlier exchanges plus the current request. Repeated inputs were dropped. A reminder can repeat an earlier user phrase. In training, scripts supply these clues. In the demo, a separate [reader](READER.md) has to find the phrase, check its source and decide whether to include it.

The writer can read 160 input tokens and up to twelve earlier exchanges. The synthetic training windows actually held zero to seven previous exchanges, most often five. The writer never trains on a single unbroken 30-turn sequence. Long-range recall depends on what the reader supplies. The same limitation applies to saved conversations.

There are 51,139 different tokenized target replies among the 709,239 new conversation windows. Of those replies 31,026 occur once, and one occurs 11,221 times. Distinct prompts can still teach repetitive language. The 32 new benchmark conversations were fixed before building the data, with their grading labels kept separate.

## How much was reused?

The reuse audit checked the 6.5 through 7.0 training files. It compared entire encoded input and answer pairs, then counted positions covered by matching spans at least 13 tokens long, including formatting and common phrases.

- **39,349,652 tokens (9.84%)** belong to identical earlier examples. This includes all the planned rehearsal plus 2,475 additional chat pairs accounting for 284,350 tokens.
- **71,852,902 tokens (17.96%)** occur in shared stretches under the second test, including 18,843,517 target positions. These two measures overlap and should not be added.
- No complete pair in the new scripted conversation or prose groups matched the earlier files. We still found 24,698,338 positions in the scripted conversations within shared stretches. The audit cannot establish novelty relative to earlier pretraining, detect every paraphrase or measure independence between scripts.

## Optimisation and checks

| Stage | Updates | Tokens | Targets |
|---|---:|---:|---:|
| Opening dialogue | 1–612 | 9,242,042 | 1,114,521 |
| Mixed text and dialogue | 613–23,911 | 360,299,577 | 246,490,268 |
| Closing dialogue | 23,912–25,978 | 30,458,381 | 5,033,284 |

We start with the full-precision 7.0 master parameters and scales and a fresh AdamW optimiser. The forward pass uses ternary linear layers from the first update. We use seed 710963, batches grouped by length and task, a 16,384 token budget, BF16 autocast, FP32 parameters and gradient clipping at 1. Maximum learning rates are 0.0000031 for the weights and 0.00019 for scales. The schedule warms up over 180 steps, follows a cosine curve and tapers over the final 3%. Only the 48,564 legacy rows labelled `old` blend 15% label loss with 85% distillation from an earlier project writer at temperature 2. The remaining batches use target cross-entropy.

The exported model stores groups of 128 ternary weights with learned scales and uses 8-bit embeddings. The file is 62,546,944 bytes. It does not store every parameter at 1.58 bits. The reader’s 121-parameter reminder gate is trained separately. The project keeps the final training update regardless of intermediate development scores.

For an independent check, `audit-tokens.py` compares the training JSON rows with the binary stream, verifies the target boundaries and recomputes the order hash. The evidence archive contains the counts, manifests, checkpoints' aggregate scores and training log. The raw source collections and optimiser states stay local. See [reproduction instructions](REPRODUCE.md).
