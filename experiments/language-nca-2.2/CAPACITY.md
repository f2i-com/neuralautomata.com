# Model capacity and CPU replay

This experiment has two separate measurements. [The historical audit](results/capacity.json) recomputes the original five-skill summaries and verifies the archived checkpoints. [The new replay](results/capacity-replay.json) runs those exports through the 2.2 graph reader and its decoder setting. The historical table describes 2.0. Use the new replay for precision and runtime comparisons within 2.2.

## Historical capacity comparison

We reused 12 completed 2.0 runs. Each trained a shared model from scratch for 1,536 updates at batch size 88. The scenario, labels, vocabulary and order stayed fixed within each seed. The three token counts were 6,186,821 for seed 11, 6,187,124 for 23 and 6,186,416 for 47 at every size. The AdamW schedule used 5% warm-up, a peak of 0.0003, cosine decay, weight decay 0.01 and gradient clipping at 1.0. The NVIDIA GeForce RTX 5090 runs used BF16 training and FP32 scoring. Training time summed to 0.187 GPU hours for the 12 measured runs. Wall time depends on hardware and parallel work.

Before those runs, the recorded CPU smoke test reduced loss from 19.199 to 0.022 on a repeated batch. Checkpoint resume and export checks passed. A separate 10M pilot at seed 11 trained for 256 updates on 1,031,233 tokens. It took 11.66 seconds and reached 96.1% on the development relation labels. The main run restarted from the seed. The audit checks the pilot endpoint against its frozen hash and regenerates the sampler hashes for each schedule.

The development policy required at least 95% supported factual replies, 80% coverage and no unauthorised writes in regression tests. The original selection chose the smallest qualifying size within two percentage points of the best qualifying mean and within five points on every skill. All sizes qualified. The 5M model won this rule, and rescoring development with stricter checks preserved that choice. The script also reran 19 archived reader and XDB tests, including both approval refusals, review selection and reopening. The current 2.2 permission tests are separate.

### Original strict scores

Each skill, the equal-weight mean, complete dialogue rate and false assertion rate are percentages. The first skill requires an exact set of facts and spans. Context uses subject and action. Pairs require both variants. Proof requires an answer with the right evidence. The raw reply score precedes fallback. Each complete dialogue requires all its turns. False assertions use factual replies as denominator. Costs come from the original seed 11 INT8 standalone file and the Chromium source worker. The 95th percentile covers 100 warmed requests. Desktop viewport checks offer no measurements on a physical phone.

| Base | Parameters | Facts | Context | Pairs | Proof | Raw reply | Mean | Dialogue | False | Offline MB | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 5M | 4,956,160 | 55.78 | 85.10 | 80.86 | 87.51 | 86.94 | 79.24 | 9.90 | 2.82 | 7.236 | 8.9 |
| 10M | 9,969,664 | 53.50 | 85.10 | 83.14 | 88.51 | 87.94 | 79.64 | 20.93 | 2.78 | 13.961 | 12.9 |
| 25M | 24,991,744 | 52.57 | 85.09 | 80.68 | 87.30 | 86.74 | 78.47 | 0.93 | 2.83 | 34.072 | 34.6 |
| 50M | 49,938,432 | 50.62 | 85.10 | 69.36 | 80.56 | 79.99 | 73.12 | 0.00 | 3.00 | 67.425 | 85.4 |

The 2.0 graph and plain index exclude the 16,384 cellular parameters. All four totals include them. The archive keeps module counts, actual byte sizes including scales, browser versions, timing samples, memory measurements, raw counts, each seed and panel, failure categories and secondary controls. The browser expands quantised weights back to FP32. Its linear arena alone used 27.79, 51.18, 117.90 and 225.18 MB respectively. Additional browser memory includes the source buffers, JavaScript and page rendering.

### Paired uncertainty

| Base | Seed 11 | Seed 23 | Seed 47 | Seed SD | 95% interval for mean |
| --- | ---: | ---: | ---: | ---: | ---: |
| 5M | 78.36 | 77.67 | 81.69 | 2.15 | 78.81 to 79.67 |
| 10M | 83.98 | 75.56 | 79.36 | 4.22 | 79.25 to 80.02 |
| 25M | 79.08 | 77.45 | 78.89 | 0.89 | 78.11 to 78.84 |
| 50M | 68.30 | 76.17 | 74.90 | 4.22 | 72.76 to 73.48 |

The original data used 20,000 training, 1,000 development and 1,000 test world families. Each family has an original and an edited story. The audit verified the split files and manifest, which record one exact overlap and 12 shared event graphs quarantined during generation. Familiar templates deliberately recur. The public regression names were excluded. These are generated stories. The deterministic parser fits the generator particularly well.

All five measures first average families within each panel, then give equal weight to familiar language, unfamiliar wording, novel combinations and longer stories. The paired bootstrap averaged corresponding seeds, then drew 250 families per panel with replacement in each of 10,000 replicates. Each family carries both variants. The 5M minus 10M mean was −0.40 percentage points, with a conditional 95% interval of −0.52 to −0.26. The intervals condition on these seeds. Seed variability is considerably larger than this difference.

### Retrieval controls on the same generated questions

| Base | Passage scan | Plain | Graph | Grid | Hybrid |
| --- | ---: | ---: | ---: | ---: | ---: |
| 5M | 44.45 | 75.97 | 87.51 | 69.51 | 85.62 |
| 10M | 44.66 | 76.96 | 88.51 | 70.48 | 86.61 |
| 25M | 44.21 | 75.76 | 87.30 | 69.21 | 85.41 |
| 50M | 40.29 | 70.00 | 80.56 | 63.73 | 78.79 |

These are inference switches over the same weights. The 5M grid trailed graph by 18.00 points, with a paired 95% interval of 17.46 to 18.53 points behind. Hybrid ranks graph candidates and depends on graph retrieval. The passage scan reads the first sentence matching a name. The plain reader can use one record. An independent one-step grid control with fixed rule-extracted records scored 2,003, 1,998, 2,002, 2,001 and 1,997 of 2,048 queries at 0, 1, 2, 4 and 8 updates. At four ticks, shuffling placement gave 2,002. Removing the sole supporting fact produced 1,318 abstentions in 1,318 trials. Removing another fact left 1,285 correct. The audit counted 286 subject hash collisions, 240 duplicate encodings and zero overflow events. These results give little evidence of a propagation advantage.

A separate application-only diagnostic gave 32,206/32,206 turns on the generated grammar under its original action and proof checks. It covered 2,000 exact fact sets with contextual parsing and 1,417 when parsing sentences independently. First-mention, last-mention and keyword heuristics passed 16,688, 14,668 and 9,667 turns. Empty and shuffled passages passed 11,815 and 11,811, respectively, in part because many questions legitimately lack an answer. The 10M seed 11 contrastive and supervised-only controls tied on semantic pairs at 92.68%. The saved audit also includes delayed references, restricted history, gold facts, annotated boundaries, terminal deletions, unrelated deletions and 1.21 writer comparisons. The results in this paragraph belong to their individual diagnostics.

### Longer schedules from 2.1

The 2.1 duration experiment reused the original reader and seed 11 with 8,192 updates and 32,996,769 tokens per size. The optimiser stretched the warm-up and cosine schedule. These runs shared a sampler prefix with their shorter counterparts and started from the initial seed. They were scored on 300 different conversational turns. Exact scores changed from 61 to 60, 57 to 57, 54 to 56 and 50 to 50 in ascending order of size. Every paired interval includes zero. This comparison has one seed per size. It cannot establish convergence or replace the three-seed historical study.

## New 2.2 graph replay

Each condition runs the actual application dispatch in its own Node process with the same WebAssembly kernel used by the full reader. Each receives a single export selected by path, the text and the questions. Gold labels and record IDs stay in Python. Timing includes the synchronous JavaScript and WebAssembly work in the worker dispatch. It excludes browser rendering and posting a message across threads. The duration of the first call is separate from the first ten warm-up requests. Two subsequent repetitions of the 50 questions give 100 timed turns. Each story is re-indexed with fresh state before its first turn. The repetitions must return identical structured outputs within each condition. The 95th percentile uses the 95th sorted latency. Peak RSS is the per-process high-water mark in KiB. It includes file loading, buffer copies and temporary memory. It cannot predict a phone’s memory usage.

The fixed suite uses 16 published development fixtures from the 2.0 parity test. One old expected action changes under 2.2. The four-step question about Uma’s chain now expects Sydney. The replay saves question texts, expected outcomes, FP32 records, export hashes and every field that changes at lower precision. Exact accuracy here checks action and value alone. The comparison separately counts differences in the requested relation, entity and evidence IDs, evidence sentence and argument spans, candidates, raw draft, fallback, final text and base model labels. Every supplied sentence span must recover its exact source from Unicode code points. A matching span between two exports can still be the wrong span. These probes measure software consistency on known examples and leave generalisation to the unseen stories.

The 2.2 full reader retains the base model with 10,376 question parameters, 6,629 travel parameters and 7,405 semantic parameters added to each size. Total inventories are 4,980,570, 9,994,074, 25,016,154 and 49,962,842 parameters. The graph inventory excludes the 16,384 cellular parameters. These counts describe available weights. Which of them a request uses depends on the passage, question and response mode. The base network remains advisory for graph evidence. In decoder mode it predicts an action and relation frame. A deterministic composer fills the slots and checks the draft. A matched final answer may reflect a fallback. The measurement records each fallback separately.

Probability differences use the same 2.2 WebAssembly dispatch and each size’s own FP32 predictions as reference. They cover the winning relation score, question support and 16 sentence-type outputs per query. The measured deltas describe quantisation drift. Separately, the original 2.0 audit compared WebAssembly with PyTorch using matching dequantised weights and absolute tolerance 0.0001. Those archived comparisons had zero probabilities outside tolerance for any size or precision.


The 5M INT8 run illustrates why the raw and final fields matter. After “Where does Cora live?” returned Lisbon, the question “Who works there?” produced the draft “Lisbon works in Karel.” The role check replaced it with “Karel works in Lisbon.” Another draft changed a possible move to an actual move. Validation restored “Vera might move to Hobart.” Some fallbacks preserve the same wording when the plan contains multiple links. The count of fallbacks alone cannot tell how often a draft was factually wrong.

The [2.2 Chromium source benchmark](results/sizes-browser.json) separately measures INT8 requests with the browser worker. Shell timing and browser timing use different harnesses, request sets and response modes. Cross-engine offline checks cover the packaged files. Results can vary under concurrent work.


| 2.2 base | INT8 weights MB | Offline HTML MB | Chromium source cold ms | Index ms | Median ms | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 5M | 5.217 | 7.438 | 848 | 231 | 5.4 | 6.9 |
| 10M | 10.261 | 14.164 | 1,242 | 378 | 12.6 | 15.8 |
| 25M | 25.345 | 34.274 | 3,666 | 748 | 33.1 | 38.4 |
| 50M | 50.360 | 67.628 | 8,895 | 1,359 | 65.3 | 73.0 |

Only the 5M full and Mini readers ship as standalone files. The alternative package sizes were measured by constructing the HTML. Chromium ran graph retrieval in conversation mode over the local source worker, with 10 warm-ups followed by 100 timed turns. The following Node figures use the graph with decoder mode and a different mix of questions.

| 2.2 base | Format | Correct / 50 | Fallbacks | Changed drafts | Changed final text | Maximum probability drift | Node p95 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 5M | FP32 | 50 | 13 | 0 | 0 | 0.0000 | 11.0 |
| 5M | INT8 | 50 | 13 | 0 | 0 | 0.0151 | 11.8 |
| 5M | INT4 | 50 | 13 | 1 | 0 | 0.1801 | 12.2 |
| 10M | FP32 | 50 | 13 | 0 | 0 | 0.0000 | 21.4 |
| 10M | INT8 | 50 | 13 | 0 | 0 | 0.0152 | 21.1 |
| 10M | INT4 | 50 | 13 | 0 | 0 | 0.1865 | 21.5 |
| 25M | FP32 | 50 | 13 | 0 | 0 | 0.0000 | 53.7 |
| 25M | INT8 | 50 | 13 | 0 | 0 | 0.0092 | 54.1 |
| 25M | INT4 | 50 | 13 | 0 | 0 | 0.1229 | 49.9 |
| 50M | FP32 | 50 | 13 | 0 | 0 | 0.0000 | 137.1 |
| 50M | INT8 | 50 | 13 | 0 | 0 | 0.0090 | 117.2 |
| 50M | INT4 | 50 | 13 | 0 | 0 | 0.1610 | 101.5 |

All 12 exports got the expected action and value on each of the 50 regression questions. No precision switch changed any action, value, entity or evidence ID, span or final reply. Across the eight quantised conditions, 3 query label sets and one raw draft changed relative to their respective FP32 runs. The 5M INT4 version produced an empty draft on the conflicting-city fixture. Validation preserved the clarification. Passing these development fixtures cannot establish accuracy on unfamiliar material.

## Reproduction

Run from `experiments/language-nca-2.2`. The portable check needs only Python 3.11 and the supplied JSON and worker files.

```sh
python -B -X utf8 sweep22.py verify
```

Full regeneration reads the sibling experiments and their large local run directories. Use the environment from `requirements.txt`, Node 24.19.0 and the original 2.0 and 2.1 experiment sources. The audit reads the sibling files, recomputes the strict results from family-level records and checks hashes. It never trains or writes to those directories.

```sh
python -B -X utf8 sweep22.py archive
python -B -X utf8 sweep22.py replay --resume
python -B -X utf8 sweep22.py verify
```

The equivalent single command is `python -B -X utf8 sweep22.py all --resume`. Omit `--resume` for fresh timing. The cache in `runs/capacity/` checks the runtime, runner, Node version, model and prompts, plus the payload digest. Timing can vary with operating system and concurrent load. Preserve the archived reports before rerunning. Complete deployment checkpoints and timed query vectors stay outside source control.

### Rebuilding earlier checkpoints separately

For an independent rerun, use a detached copy of the complete local research checkout with enough GPU memory and disk space. The public package excludes optimiser state, generated training worlds and the large original model files. The earlier 1.21 writer measurement also needs its earlier dependencies. Follow [the original pipeline](../language-nca-2.0/REPRODUCE.md), including data preparation, CPU smoke check, 10M pilot, selection before test evaluation, strict rescore and export. The key training commands inside the separate 2.0 checkout are below.

```sh
python -B -X utf8 -m reading.prepare --config configs/study.yaml --audit
python -B -X utf8 -m reading.cache
python -B -X utf8 -m reading.verify --smoke --device cpu
python -B -X utf8 -m reading.train --size 10m --seed 11 --pilot --resume
python -B -X utf8 -m reading.sweep --freeze
python -B -X utf8 -m reading.sweep --sizes 5m 10m 25m 50m --seeds 11 23 47 --resume
python -B -X utf8 -m reading.sweep --control --sizes 10m --seeds 11 --resume
python -B -X utf8 -m reading.export --all-sizes --precision fp32 int8 int4
```

Complete the development, selection, evaluation and report steps from the linked guide. Then use the [2.1 duration and scaling commands](../language-nca-2.1/README.md) in its separate directory. Preserve the new manifests with the new runs. Numerical and runtime differences can change hashes. A rerun with different weights cannot stand in for a hash-matched replay of the original archive.
