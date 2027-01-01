# Recall 6.4 evaluation

**Experimental. Keep 6.3 available.** The rehearsed writer missed the raw reasoning target on the unchanged 500-world test. Correcting its answer from evidence does not restore draft quality.

## Reproduce

Run from the repository root with Node 22.12+, Python, PyTorch and the training dependencies. Use a fresh output directory per study. A smoke run checks the path through each family. Only the full run produces the reported denominators. The full comparison below includes both complete training arms, each with its own `recall.bin` and `writer.json`, in `new/` and `mixed/`. The selected release defaults to `v64/`. Pass `--writer DIR` for an explicit override.

```sh
npm run eval:recall-six-four -- --smoke --device cpu --out checks/64/sanity
npm run eval:recall-six-four -- --full --device cuda:1 --train ../recall64-work/train --out checks/64/study
node experiments/recall-six/v64/eval/audit.mjs checks/64/study
node experiments/recall-six/v64/eval/extract.mjs checks/64/study checks/64/side-by-side
```

`audit.mjs` independently compares ten new packed greedy runs with Node SIMD WASM. Optionally append a 6.3 evaluation root containing `v63/main.jsonl` and `chats/v63.jsonl` to compare historical controls too. `extract.mjs` writes the 48 changed-wording drafts separately to `drafts.md`, their checked outcomes to `changed-wording.jsonl`, and per-world gains, losses and all five writer variants to `legacy-pairs.jsonl`.

CPU and `cuda:0` are also supported. Without `--train`, full mode compares released controls with the installed candidate, omitting the unblended training variants and training-data audit. The five-writer extract requires both training variants. A completed study refuses reuse. For interrupted studies use the same arguments plus `--resume`. Only matching source, hardware, protocol and weight records permit resuming a started run.

## What was fixed before fitting

The study generated `challenge.jsonl` and froze the outcome criteria before fitting (seed 64109653, SHA-256 `aef4ec13f9ded5d576788b6e511063d829a1a5744127cd04ff8a3d69e13e327c`). The design, outcome definitions and gates are in `protocol.mjs` and the emitted `freeze.json`. Each family has 100 matched worlds and 200 sides. A strict pair needs both sides correct. The two primary endpoints are verified supported answers with literal UTF-16 offsets on ambiguous names, and correct event paths or appropriate withholding on unsupported stories. Exploratory endpoints include wording, reasoning and intent. Regexes and word lists are conservative automatic checks. Human ratings remain pending.

`study.json` records hashes and `backend.json` records the environment. Node drives the actual JavaScript reader and checker. A separate process decodes only packed model weights and final token IDs using greedy FP32 PyTorch, no TF32, seed zero, up to 160 input and 96 output tokens. The run used Node 24.19.0, Python 3.11.6 and PyTorch 2.11.0+cu128 on an RTX 5090. The decoder cache is indexed by model SHA-256 and the complete ID sequence. No labels, desired text or classifier targets enter generation. The cache accelerates duplicate deterministic requests, so use browser measurements for latency.

A, B, C and D on `legacy/` use the original fixed prompts, original labels and original grading. A separate D pass replays both actual chat readers with the specified approvals. `live/` runs 88 scripted chats, 220 turns per release including 90 setup turns. Each reader follows its own displayed history. Its other writer receives identical inputs at each turn and cannot affect the next input. `fresh/` fixes both readers' entire visible histories with neutral acknowledgements. Crosses are named **reader–writer**. Component ablations remove one option on the affected families only.

Individual records include supplied and retained history, token IDs, plan, evidence, parser/action diagnostics when available, draft, checked text, displayed text, origin and grade. Use `summary.json` in each folder for fallback and error counts, changes, bootstrap intervals and world IDs gained or lost. The delta is candidate minus control in percentage points. Intervals resample paired worlds 10,000 times with replacement, both sides together, seed 62905, percentile 95%. Live rollouts cluster all associated turns. These are conditional on one training seed and a synthetic template distribution. They do not quantify generalisation to arbitrary dialogue or variability across training seeds.

## Fixed historical controls

The historical cross-check matched 4,000/4,000 original 6.3 fixed requests and 220/220 original app turns, including input IDs, greedy output IDs, checked text and verification flags. The selected writer's first and last fresh turn in each family matched Node WASM on all 10 probes, including mistakes. This samples parity and does not establish it for all rows.

After a separate parser test revealed a negated auxiliary could be mistaken for part of a name, a guard was added to `entities.mjs`. We replayed the full study with the same checkpoint, using cached packed drafts only for identical model and input hashes. The initial 196.06 s study and the corrected 143.24 s study agreed on all 24,280 recorded rows across 25 conditions, excluding elapsed parser times. These rows include repeated inputs and swaps. They are one challenge with a repeated validation. No decoder errors, overflow or stale results occurred in either study. A further CPU smoke run took 9.16 s. None of these runtimes estimate interactive latency.

| Mode | Raw pairs 6.3 → 6.4 | Gained / lost | Change in pp [95% interval] | Checked pairs each |
|---|---:|---:|---:|---:|
| A | 161 → 132 | 17 / 46 | −5.8 [−9.0, −2.8] | 0/500 |
| B | 185 → 150 | 17 / 52 | −7.0 [−10.2, −3.8] | 25/500 |
| C | 360 → 335 | 1 / 26 | −5.0 [−7.0, −3.0] | 400/500 |
| D | 455 → 417 | 1 / 39 | −7.6 [−10.0, −5.4] | 500/500 |

Each raw denominator is 500. Checked counts are constrained by allowed evidence. A has no verification. The 6.2 D control reproduced 477/500, with 27 gains and 5 losses against 6.3. At full training strength new-only reached 403/500 and mixed reached 408/500. The development-selected 85% mixed update reached 417/500. All adapted variants missed the 477 target. All five D runs achieved 500/500 after checking.

For 6.3 → 6.4 the five D families (100 each) changed from 80 to 80 for polarity, 99 to 84 for role, 86 to 82 for reference, 95 to 89 for visible paths and 95 to 82 for saved paths. The sole gain was `full-reference-027`. All losses are listed under `arms.v64.vsControl.D.raw.lost`. The selected writer passed 881/1,000 sides, 60 pending counted as misses. The checker accepted 870 drafts and rendered 130 replies from evidence, versus 943 and 57 previously. Strict grading and checker acceptance are independent. No wrong verified D answers. Replaying D with the 6.4 reader changed evidence records for 800 sides but no writer input IDs. Keeping the 6.3 writer reproduced 455. The decline is attributable to the writer in this test.

## Existing app rollouts and swaps

| Reader | Writer | Changed wording draft / verified, of 48 | Delayed draft / verified, of 18 | Displayed questions / repeats, of 40 |
|---|---|---:|---:|---:|
| 6.3 | 6.3 | 48 / 30 | 17 / 17 | 38 / 1 |
| 6.3 | 6.4 | 42 / 30 | 17 / 17 | 34 / 16 |
| 6.4 | 6.3 | 48 / 36 | 18 / 18 | 33 / 0 |
| 6.4 | 6.4 | 46 / 36 | 18 / 18 | 29 / 3 |

The 24 unchanged wording turns passed in all crosses. Verified failures on changed wording fell from 18 to 12 abstentions, no wrong verifications. By complete pairs, 3/24 gained and none lost, +12.5 pp [0, 25]. The new draft lost one pair, −4.17 pp [−12.5, 0]. One additional delayed chat was entirely correct out of six, +16.67 pp [0, 50]. Both gains survive the frozen writer swap. They cannot be attributed to writing improvement. The live candidate rewrote two social drafts for instruction compliance. The topical and fresh display proxy remained at 13/40. Fewer questions alone would be ambiguous.

## New matched worlds

Raw and shown columns below are numbers of **complete pairs out of 100**. Shown factual replies require evidence, even when an unverified draft happens to be right. Intent uses an automatic proxy.

| Family | Raw 6.3 → 6.4 | Change in pp [95% interval] | Shown 6.3 → 6.4 | Change in pp [95% interval] | Shown gained / lost |
|---|---:|---:|---:|---:|---:|
| Names with offsets | 61 → 65 | +4 [−2, 10] | 0 → 88 | +88 [81, 94] | 88 / 0 |
| Event path or withholding | 2 → 69 | +67 [58, 76] | 13 → 100 | +87 [80, 93] | 87 / 0 |
| Changed wording | 80 → 80 | 0 [−5, 5] | 50 → 71 | +21 [13, 29] | 21 / 0 |
| Intent proxy | 14 → 40 | +26 [15, 36] | 33 → 65 | +32 [20, 43] | 38 / 6 |
| Reasoning | 87 → 85 | −2 [−8, 4] | 100 → 100 | 0 [0, 0] | 0 / 0 |

**Names.** The 6.3 reader does not emit the required UTF-16 endpoints. For a more comparable secondary check, require the right verified subject and value with matching source sentence, allowing missing offsets. This gives **68 → 88 pairs** (136 → 176 sides of 200). In the candidate, all 176 included literal offsets. It withheld the other 24, all involving accented forms. Of 200 drafts, 139 passed. For example, a draft put Noël in Linz even though the source said Laval. The reader withheld this answer as unsupported. Accent handling remains incomplete.

**Stories.** Of the 200 new sides, 114 have accessible, consistent handovers. All 114 displayed the correct answer with matching actor, recipient, object, time and source. All 54 supported causes matched. The writer supplied 105/114, with nine corrections from evidence. The remaining 86 required withholding (68 unknown, 18 clarification). Only 50/86 drafts expressed uncertainty. The 6.3 checked result comprises 44 legitimate non-answers and zero supported paths. Display passes for positions 11, 32, 64 and 65 were 50/50 each, including 12, 12, 12 and 50 negatives respectively. Draft passes were 43, 42, 42 and 28. An always-withhold policy would pass 25 complete pairs, so this test includes a substantial abstention baseline.

**Wording and paths.** The candidate passed 172 raw wording sides and verified 144/200. It withheld 42 and treated 14 as conversation. Twelve of these unverified drafts happen to be right, yet receive no evidence credit. Reasoning passed 176 raw and 200 supported sides. The reasoning set runs from a direct lookup to three friend links followed by a city lookup. Across all 1,000 new sides the candidate had 552 writer verifications, 82 answers rendered from evidence, 134 unknowns, 38 clarifications, 154 unaltered conversational outputs and 40 instruction repairs. No decoder errors, overflow, stale results or wrong verified values were found.

### Swap and component checks

Numbers are **raw / displayed pairs** out of 100 on exactly the same visible inputs.

| Reader | Writer | Names | Stories | Wording | Intent | Reasoning |
|---|---|---:|---:|---:|---:|---:|
| 6.3 | 6.3 | 61 / 0 | 2 / 13 | 80 / 50 | 14 / 33 | 87 / 100 |
| 6.3 | 6.4 | 64 / 0 | 19 / 13 | 80 / 50 | 38 / 53 | 85 / 100 |
| 6.4 | 6.2 | 70 / 88 | 2 / 100 | 88 / 71 | 23 / 61 | 91 / 100 |
| 6.4 | 6.3 | 60 / 88 | 2 / 100 | 82 / 71 | 16 / 67 | 87 / 100 |
| 6.4 | New-only | 62 / 88 | 72 / 100 | 80 / 71 | 42 / 70 | 84 / 100 |
| 6.4 | Mixed | 64 / 88 | 69 / 100 | 78 / 71 | 40 / 65 | 84 / 100 |
| 6.4 | Selected | 65 / 88 | 69 / 100 | 80 / 71 | 40 / 65 | 85 / 100 |

The reader changed 378 of 1,000 model inputs. With the selected writer, disabling the neural parser lowered displayed wording from 71 to 50 pairs. The other four scores were unchanged. Disabling profile rules left 9 supported name pairs and 27 wording pairs. Disabling events left 19 draft and 13 displayed story pairs. Removing history dropped reasoning to 0/100 and left only the 25 doubly unsupported story pairs successful. Without intent control the intent proxy reached 38 raw and 53 displayed pairs. With just the cue removed it reached 38 and 64. Most gains therefore cannot be credited to the cue.

### Conversational limits

Of 200 action predictions, 180 matched. The other 20 treated celebration with “no questions” as listening and still passed the short-response proxy. The selected writer asked no unwanted questions on 60 listening requests and missed none of the 40 requested questions or 20 clarifications. All 60 listening replies were the same sentence. Topic matching on invitations rose from 24 to 36/40 after checking. Clarifications naming both people rose from 5 to 20/20. Although all 20 advice replies looked like one suggestion, only 5 drafts and 3 displays contained a topic term. Topic switches matched 6/20. The checker intervened on 24 invitations, 15 advice requests and one acknowledgement. It sometimes replaced a relevant suggestion with a generic one.

The matched intent generator produced 91 different contexts and 198 distinct turns across 100 intended pairs. A supplementary paired bootstrap giving each unique context equal weight estimated +34.07 pp [21.98, 46.15] displayed. This does not remove template dependence. Give reviewers only `blind.jsonl` (480 shuffled rows, two releases of 200 new intent and 40 existing social examples). Keep `private-key.jsonl` separate. Judge requested behaviour, relevance, directness, repetition and appropriateness before unblinding. No human ratings have been collected.

### Data checks

`overlap.json` compares the final, token-limited writer inputs with regenerated training and development requests. There were no identical token sequences or normalised complete prompt matches across 5,745 per-family distinct inputs. A broad structural mask replaces titlecase words, potentially masking cities too. It matched 120 of 358 distinct name requests in mixed training and 4 of 24 live control requests in each training arm. `matches.jsonl` records these 128 structural hits. Individual utterances overlap too, including familiar question templates. See `singleTurns` for the parser and writer comparisons. The worlds are new but use some familiar phrases and names. The parent writer’s original pretraining falls outside this audit.
