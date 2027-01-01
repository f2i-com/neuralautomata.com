# Recall 6.5 benchmark

**Experimental.** The small distilled writer answered both sides correctly on 460 of the 500 original Combined pairs, up from 417 with 6.4. The 249,073,920 parameter full precision writer reached 461. The larger writer gained a single pair on this test. This short adaptation cannot establish the benefits of a full training run at this scale.

## Run the comparisons

Use the website root and a new output directory. This example assumes exports in `../recall65-work/train` and the filtered dataset in `../recall65-work/data`. The commands use Node 24.19, Python 3.11.6, PyTorch 2.11.0+cu128 and two local RTX 5090 GPUs. A single GPU works by setting every device to `cuda:0`. The CPU smoke is only a wiring check.

```powershell
$v = 'experiments/recall-six/v65/eval'
$d = 'checks/65/compare'
$t = '../recall65-work/train'
npm run eval:recall-six-five -- --smoke --device cpu --out "$d/smoke"
npm run eval:recall-six-five -- --full --device cuda:1 --out "$d/release"
node "$v/audit.mjs" "$d/release" ../recall64-work/eval/safety
python -B "$v/check_overlap.py" ../recall65-work/data "$d/release"
npm run eval:recall-six-five -- --full --device cuda:1 --out "$d/ablation" --reference "$d/release" --ablation "$t/plain"
npm run eval:recall-six-five -- --full --device cuda:1 --out "$d/scale" --reference "$d/release" --large "$t/large" --q4 "$t/q4" --ptq "$t/ptq"
npm run eval:recall-six-five -- --full --device cuda:0 --out "$d/qat" --reference "$d/release" --qat "$t/qat"
npm run eval:recall-six-five -- --full --device cuda:1 --out "$d/continued" --reference "$d/release" --ptq "$t/second"
node "$v/compare.mjs" "$d/ablation" ablation "$d/release" v65 "$d/distillation.json"
node "$v/compare.mjs" "$d/scale" ptq "$d/qat" qat "$d/ptq-vs-qat.json"
node "$v/compare.mjs" "$d/continued" ptq "$d/qat" qat "$d/matched-qat.json"
node "$v/scale-parity.mjs" "$d/scale" q4 large "$d/q4-parity.json"
node "$v/scale-parity.mjs" "$d/qat" qat ternary "$d/qat-parity.json"
```

The second argument of `audit.mjs` is optional. It supplies the previous full study for checking historical controls. To reuse compatible greedy outputs add `--cache ../recall64-work/eval/safety` to the primary full run. This was used for the recorded run. The cache checks the environment, decoder and model, then uses complete input-token hashes. To resume an interrupted run repeat its command with `--resume`. Completed runs reject reuse. The extra writers can be evaluated in separate folders with any subset of the four scale options and the ablation option. A secondary replay must cite a completed primary study. The extra writer receives the same actual input IDs as the released small 6.5 writer. It cannot influence the next displayed context.

## Method and evidence

The original 500 paired worlds use the existing frozen reader, fixtures and scorer. A separate pass runs the same cases through each actual Combined reader. The 88 scripted chats cover 220 turns per version including 90 setup messages. In a reader–writer swap the reader follows its own displayed transcript. Each other writer sees that reader's exact input. All three small writers ran with all three readers. A transcript snapshot now captures precisely the previous turns at dispatch time. An earlier logger retained a mutable reference to later appends. The corrected logs reproduce the archived predictions.

The 6.4 frozen five-family study has 100 matched worlds per family. We also froze 128 new pairs before fitting, including names with decomposed accents, ambiguous references, changing requests around new hobbies and varied path lengths. `reserved.jsonl` contains 256 sides, SHA-256 `2436febaf9f91b1f4358bd105a8a103b7d85552a97b0cecd2e8b4cf21e4317be`. The ambiguity pair consists of an underspecified pronoun and a separate direct query. It tests recognition of ambiguity and the precise named answer. It does not test a multi-turn resolution. Both sides must pass. The scorer requires literal evidence offsets on the accented lookup, the right name and value, and a checked answer. The clarification requires a single question naming both people. Unknown values do not receive credit.

The decoding process received model identifiers and token IDs, with greedy FP32 prediction and TF32 disabled. Writer input was capped at 160 and output at 96 tokens. The archived controls matched all 10,440 predictions by supplied IDs, output IDs, checked text and verification flags. The 34,284 primary trial rows include repeated inputs and controlled swaps. There were no stale results, decoding failures or input overflows. All 18 sampled small-writer replies matched independent WebAssembly SIMD decoding, including mistakes. The four-bit and ternary-aware WebAssembly writers each matched six of six benchmark requests, including their full greedy token sequences. These samples do not guarantee equivalence on every possible input. Use the browser measurements for speed.

The local evidence folder contains the initial full run in `release` (140.79 s), validation after adding the optional scale decoder in `validation` (183.04 s), and a replay after guarding question-like memory proposals in `guarded` (149.11 s). All 34,284 records matched across all three runs after excluding elapsed parser time. All summaries and review sheets matched byte for byte. The two replays reused only matching model and token IDs. They are validations on the same cases. See `comparison.json`, `guarded-check.json`, and `recheck.mjs`. The archive named `release` in these results refers to the local study.

Intervals use 10,000 paired bootstrap resamples of complete worlds with replacement. Social rollouts cluster complete chats. They describe variation within the synthetic task distribution at one training seed. A limited range of phrases, familiar structures and repeated topics restrict the interpretation. We used the original grading criteria throughout and did not reselect weights with these scores.

## Core result

| Mode | 6.3 drafts | 6.4 drafts | 6.5 drafts | 6.5 gains / losses vs 6.4 | Change in percentage points [95% interval] | Checked, each |
|---|---:|---:|---:|---:|---:|---:|
| A | 161 | 132 | 164 | 47 / 15 | +6.4 [3.4, 9.4] | 0 |
| B | 185 | 150 | 189 | 54 / 15 | +7.8 [4.8, 11.0] | 25 |
| C | 360 | 335 | 362 | 28 / 1 | +5.4 [3.4, 7.6] | 400 |
| D | 455 | 417 | 460 | 44 / 1 | +8.6 [6.2, 11.2] | 500 |

All denominators are 500 pairs. Mode A has no checking. Mode D displayed 938 verified writer outputs and 62 evidence corrections across its 1,000 turns. Both frozen prompts and the three Combined readers gave the same paired totals for each writer. Relative to 6.3 the new small writer gained six and lost one, +1.0 points [0.0, 2.2]. The earlier 6.2 reference of 477/500 remains ahead. Of 100 worlds per task, 6.4 → 6.5 was 80 → 80 on polarity, 84 → 99 on roles, 82 → 88 on reference, 89 → 95 on visible paths and 82 → 98 on saved paths.

The same 50M adaptation without teacher loss reached **456**. Distillation gained six and lost two, +0.8 points [−0.2, 2.0]. The two runs began from the same parent. Comparing 6.5 and 6.4 changes the recipe and data too. The improvement cannot all be credited to distillation.

## Language and dialogue

| Original app controls | 6.3 | 6.4 | 6.5 |
|---|---:|---:|---:|
| Changed wording drafts / 48 | 48 | 46 | 48 |
| Changed wording verified / 48 | 30 | 36 | 36 |
| Delayed verified / 18 | 17 | 18 | 18 |
| Topical and fresh displays / 40 | 13 | 13 | 12 |
| Displayed questions / 40 | 38 | 29 | 29 |
| Repeats / 40 | 1 | 3 | 4 |

All three passed 24 unchanged wording controls. There were no wrong verifications on changed wording. Twelve correct 6.5 drafts lacked evidence support. The failed queries included jobs, instruments and free time. The two previous writers also verified 36/48 and 18/18 delayed questions with the 6.5 reader. The old social metric fell on openers such as watercolour painting, which triggered a generic listening response. Unscripted conversation remains a weakness.

| Frozen 6.4 pairs, each of 100 | 6.4 draft → 6.5 | Draft change [95% interval] | 6.4 display → 6.5 | Display change [95% interval] |
|---|---:|---:|---:|---:|
| Names | 65 → 81 | +16 [8, 25] | 88 → 100 | +12 [6, 19] |
| Wording | 80 → 82 | +2 [−3, 7] | 71 → 71 | 0 [0, 0] |
| Intent | 40 → 58 | +18 [7, 29] | 65 → 92 | +27 [19, 36] |
| Reasoning | 85 → 89 | +4 [−2, 10] | 100 → 100 | 0 [0, 0] |
| Narrative | 69 → 71 | +2 [−6, 10] | 100 → 100 | 0 [0, 0] |

On 200 wording sides the reader withheld 42 and routed 14 as conversation. Intent scoring is an automatic proxy. Displayed suggestions containing a topic term rose from 3 to 18 of 20. The 6.5 writer managed 11 before checking. It asked no unsolicited questions on 60 listening turns, producing three distinct responses, up from one. It generated only one distinct celebration and one closing response. Of 200 intent displays, 45 were explicit instruction repairs. All eight displayed proxy misses involved the word “ceramics”. The frozen scoring vocabulary accepts “ceramic”, “clay”, “pot” and “pottery”. It omits the plural. The unchanged score understates some topical responses.

Holding the new reader fixed, swapping in either earlier writer still yielded 92 displayed intent pairs. The 6.3 writer needed 95 repairs and the 6.4 writer 64. With the previous reader the new writer scored 58 raw pairs but only 75 after checking. Inspect the repair labels to separate reader contributions from writer changes.

| New paired probes, each of 32 | 6.4 draft → 6.5 | 6.4 display → 6.5 | Display change in points [95% interval] |
|---|---:|---:|---:|
| Accented identity | 0 → 17 | 26 → 32 | +18.75 [6.25, 34.38] |
| Ambiguous or named | 0 → 1 | 26 → 32 | +18.75 [6.25, 34.38] |
| Listening and topic | 8 → 18 | 16 → 32 | +50 [31.25, 68.75] |
| Relationship path | 30 → 32 | 32 → 32 | 0 [0, 0] |

The previous reader wrongly verified six underspecified cases. No 6.5 case in this set had a wrong verification. The writer itself still struggled to ask for both names. Across all 256 turns the displayed origins were 117 verified drafts, 43 evidence corrections, 32 clarifications, 16 instruction repairs and 48 unmodified conversational outputs. The social set contained two distinct listening responses across 32 turns. The checker fixed 11 suggestions and five invitations. Repeating a hobby in a generic suggestion can satisfy the proxy. Human ratings are pending.

## Writer size and quantization

The same active 6.5 reader state and actual token inputs were used for every column. Every writer received 2,428 unique requests across the fixed and routed D sets, scripted app, prior worlds and new probes. Checking reached 500/500 on legacy D and 36/48 on changed wording across all variants. The table shows **draft pairs**, except the last column which shows **displayed pairs**.

| Writer | D / 500 | Names / 100 | Wording / 100 | Stories / 100 | New social / 32 | Intent / 100 | Displayed intent / 100 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 50M plain | 456 | 87 | 86 | 66 | 26 | 60 | 92 |
| 50M distilled | 460 | 81 | 82 | 71 | 18 | 58 | 92 |
| 249M FP32 | 461 | 81 | 82 | 76 | 23 | 59 | 92 |
| 249M 4-bit | 456 | 81 | 81 | 76 | 24 | 57 | 92 |
| 249M ternary after training | 441 | 80 | 76 | 79 | 22 | 33 | 91 |
| 249M ternary after second full-precision pass | 447 | 81 | 78 | 84 | 22 | 48 | 74 |
| 249M ternary-aware training | 447 | 80 | 81 | 71 | 23 | 34 | 76 |

The full precision model gained one and lost zero D worlds against 50M distilled, +0.2 points [0.0, 0.6]. The four-bit writer gained one and lost six against full precision, −1.0 [−2.0, 0.0]. Ternary conversion lost 20 and gained zero against full precision, −4.0 [−5.8, −2.4]. Further ternary-aware training gained nine and lost three against initial ternary conversion, +1.2 [−0.2, 2.6]. This last comparison includes additional training exposure. The extra matched-exposure run is a separate control.

With a second full-precision training pass followed by ternary conversion, the control reached the same 447/500. The ternary-aware variant gained three and lost three, 0.0 points [−1.0, 1.0]. Compared with this control, ternary-aware training reduced raw intent by 14 points [−22, −6] and raw narrative accuracy by 13 points [−21, −6]. On 16 of 20 closing turns the ternary-aware writer responded to a goodbye with “I’m here. Take your time.” The four-bit and small distilled writers correctly closed all 20. Inspect the underlying examples before using an aggregate score to choose a chat model.

## Data checks and review

The input audit regenerated the same normalization and structural masks used in 6.4. Of 6,805 distinct input sequences counted separately per test scope, none matched a complete training or development prompt by token sequence or normalized text. Masking titlecase tokens, including place names, produced 54 training matches. These were 42 name prompts, eight new identity prompts and four app controls. Individual utterances also recur. One new relationship history sentence and two prior name questions appeared in training. The adaptation train and development splits shared no exact token request but shared 11 normalized full prompts. This check covers the added writer adaptation only. It cannot establish what the original parent or reader had encountered.

Use `legacy-pairs.jsonl` to inspect both sides of every original Combined world, `drafts.md` for the 48 paraphrase drafts, and `changed-wording.jsonl` for their origins. Each subdirectory contains per-arm rows and a summary with failures, actions, repairs, gains, regressions and paired intervals. The blinded review file contains 912 displayed responses from the three principal apps. Share only `blind.jsonl` with reviewers. Keep `private-key.jsonl` separate. Rate requested behaviour, topicality, directness, appropriateness and repeated ideas before unblinding.
