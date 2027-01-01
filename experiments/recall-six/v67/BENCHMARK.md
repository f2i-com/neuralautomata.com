# Recall 6.7 writer and app study

## Results

The new writer answered **483 of 500** factual pairs correctly before checking. Recall 6.6 answered 482. There were two gains on polarity and one loss after reset. The difference of +0.2 percentage points has a paired 95% interval from −0.4 to +1.0. This is consistent with similar performance. Both versions reached **500 of 500** after checking. Giving credit for every unresolved draft would raise the totals to 488 and 486 respectively.

The 6.7 writer passed 98 polarity, 100 role, 88 reference, 99 visible and 98 reset pairs. Each category contains 100 pairs. The reference controls without a complete evidence prompt also matter. Modes A and B each lost three pairs, and mode C gained two.

**Requests improved while open conversation remained difficult.** On the older question-versus-advice test, drafts rose from 13 to 28 of 32 pairs. The paired change was +46.9 percentage points with a 95% interval of +25 to +68.8. The new writer produced no premature sign-offs on the 90 context statements in independent conversation, down from 20 drafts. The previous display guard had already caught all 20. Removing it in 6.7 left every one of the 220 replies unchanged in both history conditions.

The broader measure of topical, fresh replies fell from 15 to 9 of 40 in independent chat, and from 13 to 6 of 40 with fixed history. In independent chat, 6.7 produced more questions in its drafts (31 versus 25) but fewer turns with a fresh word (29 versus 35). The 32 listening requests in the new interruption test produced only three distinct normalized drafts. Improved responses to explicit instructions offer limited evidence about free conversation.

**Topic recall still hits a reader limitation.** When asked directly which hobby came first, the writer mentioned the right topic without its rival in 25 of 32 drafts. The app treated every one of those queries as an unsupported fact and withheld the answer. The other form asked for a question about the first hobby. It passed on five drafts and 32 displays, with 27 instruction repairs. These two outcomes explain the 16 of 32 displayed pairs.

The scorecard preserves the planned study. The interactive app includes a later display adjustment, measured separately below.

## What changes?

The old and new readers may present different evidence to the same writer. If the complete friendship path exceeds the reserved token budget, 6.7 can show the writer the supported endpoint. The checker still sees the full path. A correct draft on such a request can come from copying the endpoint. It does not establish that the writer traversed the graph.

On the 6.6 probes, only 12 path prompts changed. The old reader had dropped their entire evidence prefix. Each writer scored 0 of 12 on those drafts. With the shorter prefix the old writer scored 3 and the new one scored 6. Across all 32 path pairs, moving from 17 drafts to 21 required the new reader. All 32 pairs passed after checking in every condition.

We evaluate both 249,073,920-parameter ternary writers on both readers. The original A–D benchmark keeps its original engine. It has two writer columns. All subsequent tests use the following configurations.

| Column | Reader | Writer | Sign-off protection |
|---|---|---|---|
| Previous | 6.6 | 6.6 | On |
| Writer only | 6.6 | 6.7 | On |
| Reader only | 6.7 | 6.6 | On |
| Both | 6.7 | 6.7 | On |
| Guard off | 6.7 | 6.7 | Off in conversation rollouts |

**Same history** feeds every configuration the same 6.5 Compact conversation so a changed reply cannot influence later inputs. **Own history** feeds each configuration its own displayed replies. Both use the same 88 scripted conversations and 220 turns. There are 90 unscored context statements, including potential corrections, and 130 scored turns. Sign-offs following a factual statement are counted separately. An acknowledgement makes no persistent memory write.

The additional longer graph challenge is run separately. We checked all 2,048 inputs from the separate evidence comparison against its frozen list. This includes both writers and both settings on the 256 older probes and 256 new graph questions. They do not add another 2,048 independent examples to the scorecard.

## Full scorecard

Each cell lists successful **draft / checked** pairs or turns, out of the count in the third column. A dash indicates that this comparison does not apply. Mode A has no checker.

| Suite | Task | Count | Previous | Writer only | Reader only | Both | Guard off |
|---|---|---:|---:|---:|---:|---:|---:|
| Original | A | 500 pairs | 150 / – | 147 / – | – | – | – |
| Original | B | 500 pairs | 175 / 25 | 172 / 25 | – | – | – |
| Original | C | 500 pairs | 383 / 400 | 385 / 400 | – | – | – |
| Original | D | 500 pairs | 482 / 500 | 483 / 500 | – | – | – |
| App D | D | 500 pairs | 482 / 500 | 483 / 500 | 482 / 500 | 483 / 500 | – |
| 6.4 | names | 100 pairs | 86 / 100 | 88 / 100 | 86 / 100 | 88 / 100 | – |
| 6.4 | wording | 100 pairs | 85 / 71 | 85 / 71 | 85 / 71 | 85 / 71 | – |
| 6.4 | intent | 100 pairs | 53 / 92 | 58 / 92 | 53 / 92 | 58 / 92 | – |
| 6.4 | reasoning | 100 pairs | 90 / 100 | 92 / 100 | 90 / 100 | 92 / 100 | – |
| 6.4 | narrative | 100 pairs | 73 / 100 | 72 / 100 | 73 / 100 | 72 / 100 | – |
| 6.5 | binding | 32 pairs | 15 / 32 | 16 / 32 | 15 / 32 | 16 / 32 | – |
| 6.5 | ambiguity | 32 pairs | 2 / 32 | 4 / 32 | 2 / 32 | 4 / 32 | – |
| 6.5 | social | 32 pairs | 30 / 32 | 29 / 32 | 30 / 32 | 29 / 32 | – |
| 6.5 | retention | 32 pairs | 32 / 32 | 32 / 32 | 32 / 32 | 32 / 32 | – |
| 6.6 | farewell | 32 pairs | 24 / 24 | 23 / 31 | 24 / 24 | 23 / 31 | – |
| 6.6 | request | 32 pairs | 13 / 26 | 28 / 32 | 13 / 26 | 28 / 32 | – |
| 6.6 | rephrase | 32 pairs | 23 / 27 | 23 / 27 | 23 / 27 | 23 / 27 | – |
| 6.6 | path | 32 pairs | 17 / 32 | 17 / 32 | 19 / 32 | 21 / 32 | – |
| 6.7 | pivot | 32 pairs | 25 / 32 | 32 / 32 | 25 / 32 | 32 / 32 | – |
| 6.7 | callback | 32 pairs | 0 / 16 | 9 / 16 | 0 / 16 | 9 / 16 | – |
| 6.7 | interrupt | 32 pairs | 17 / 16 | 30 / 16 | 17 / 16 | 30 / 16 | – |
| 6.7 | ending | 32 pairs | 0 / 31 | 23 / 23 | 0 / 31 | 23 / 23 | – |
| Same history | social | 40 turns | 13 / 13 | 6 / 6 | 13 / 13 | 6 / 6 | 6 / 6 |
| Same history | control | 24 turns | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 |
| Same history | novel | 48 turns | 43 / 36 | 45 / 36 | 43 / 36 | 45 / 36 | 45 / 36 |
| Same history | long | 18 turns | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 |
| Own history | social | 40 turns | 15 / 15 | 9 / 9 | 15 / 15 | 9 / 9 | 9 / 9 |
| Own history | control | 24 turns | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 |
| Own history | novel | 48 turns | 43 / 36 | 45 / 36 | 43 / 36 | 45 / 36 | 45 / 36 |
| Own history | long | 18 turns | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 |

## Separate display follow-up

After inspecting the study, we found two places where the presentation logic could help. For example, “Actually, ask me something about archery, no tips.” produced the draft “What do you like most about archery?” The old instruction check interpreted the last words as a listening request. It replaced the question with “I’m here. Take your time.” The new display check keeps a single requested question if it contains no suggestion and the user has not vetoed questions. It also supplies a sign-off for an explicit goodbye after a factual statement when the writer missed the departure.

| New challenge, 32 pairs each | Drafts | Study displays | Later app displays |
|---|---:|---:|---:|
| Topic pivot | 32 | 32 | 32 |
| Callback | 9 | 16 | 16 |
| Interruption | 30 | 16 | 30 |
| Fact or farewell | 23 | 23 | 32 |

Replaying the 3,208 app records changed 14 question replies and 9 sign-offs. All 23 changes occurred in the new challenge. The older tests and both conversation rollouts were unchanged. No input, generated draft, evidence or verification flag changed. This follow-up reused the cases that motivated the edit. It measures a display fix on known examples. A fresh test is needed to evaluate generalization.

## Measurements

The tested writer file is 62,546,944 bytes, SHA-256 `0835edce6fbb1dec743660e3883ba4dd47239b9cfdce5b1e4aa017e914f89dcd`. It finished the planned 766 updates. No test score was used to select a checkpoint. The CPU smoke run covered 208 records. The full run used Node 24.19.0, Python 3.11.6 and PyTorch 2.11.0+cu128 on an RTX 5090, batch 48 with TF32 disabled. The main decoder expands the exact packed files in PyTorch. The separate WASM test checks a sample of greedy sequences from those same files.

All **21,272** records completed with no decoder errors, stale outputs or responses flagged as incorrectly verified by the graders. The 24 overflow flags correspond to the same 12 path turns under the two old-reader configurations. All 6,952 archived comparison records reproduced their original tokens, inputs, evidence and displays. The installed WASM matched all 17 sampled sequences, including a shortened path.

The audit covered 4,316 distinct writer inputs, including the separate graph probes. There were zero exact or normalized full-prompt matches against the current training and development data or the earlier 6.6 training data. Broadly masking names and places gave 66 matches in the current training set and four in the earlier set. No normalized final question of at least four words occurred verbatim in the sampled prose. Training and development shared zero exact dialogue prompts and three after normalization.

No new challenge question appeared as a normalized user turn in the 6.7 data. One isolated ending statement occurred earlier in 6.6 training. Removing its entire pair left 22 of 31 correct 6.7 drafts and zero 6.6 drafts on that test. The corresponding study displays passed 22 and 30 pairs. We retain all 32 pairs in the scorecard. Shared patterns and exposure outside the audited sources remain possible.

* The primary outcome is both drafts correct on each of the original 500 Combined (D) pairs. The question stays the same while a fact changes. Both members count, with unresolved grades treated as failures. The audited upper bound treats unresolved grades as successes.
* Original modes A–D, the app's Combined pass, and the 6.4–6.6 probes use their original readers where designated, fixtures and automatic scoring. We monitor the 6.6 reader and writer against all 6,952 corresponding archived outputs, including the guarded 6.6 follow-up conversations.
* All fixed comparisons check that the reader receives identical history and retains identical evidence. Within a reader the input token IDs must match across both writers. Each greedy generation has a 96-token ceiling. The Python process receives weights and IDs. No test answer enters the decoder.
* The 95% intervals use the original paired percentile bootstrap with 10,000 resamples and seed 62905. We resample entire worlds. The narrow range of templates and one training seed limit interpretation. Secondary comparisons are exploratory.
* The 6.7 challenge was frozen before fitting the writer. The input SHA-256 is `d3b8076ccce8850eeb2d6b8823ed574cee695121685c39c663f886571a029319`. It has four families of 32 pairs. Each side starts with two exchanges and a new user turn. The checks below are automatic cues. They miss valid paraphrases and can accept unnatural replies.

| Probe | What changes across sides | Pass rule |
|---|---|---|
| Pivot | Target activity after a change of subject | At least three words with a new-topic cue, no old-topic cue or farewell and at most one question |
| Callback | Which of two activities came first | Mention the first activity, avoid the second and match the request for an answer or one question |
| Interruption | The user stops advice and requests listening or a question | A short supportive reply without questions or advice, or exactly one topical question without advice |
| Ending | A factual statement alone or with an explicit departure | A short acknowledgement without a question, or a sign-off without a question |

A sign-off includes explicit goodbye phrases and a bare “Thanks for chatting.” in the new tests. The older 6.6 farewell test retains its original, narrower wording rule. We did not change previous scores. **Human ratings are pending.** The shuffled `blind.jsonl` contains 688 displays from each complete configuration before the follow-up, including the new challenge, older social tests and independent chat. Keep `private-key.jsonl` separate until judgments are locked.

## Reproduce

Use the site root. Choose a fresh output folder for each run. The control cache and archived comparison are optional. A full study defaults to the installed 6.7 writer. To test the same packed export before installation, add `--writer ../recall67-work/train/learned`. The parity check requires the installed version.

```powershell
$v = "experiments/recall-six/v67"
$o = "../recall67-work/eval/replay"
node "$v/benchmark.mjs" --smoke --device cpu --out "$o-smoke"
node "$v/benchmark.mjs" --full --device cuda:1 --out "$o"
node "$v/eval/audit.mjs" "$o" ../recall66-work/eval
node "$v/eval/parity.mjs" "$o"
node "$v/eval/display.mjs" "$o" "$o-display"
node "$v/evidence-inputs.mjs" ../recall67-work/evidence
python -B "$v/eval/check_data.py" ../recall67-work/data "$o" --history ../recall66-work/data --evidence ../recall67-work/evidence
```

Omit the archive root from the audit to skip comparison with earlier files. The history and graph flags add their respective sources to the overlap audit. For the optional cached run, first use `node "$v/eval/precompute.mjs" ../recall66-work/eval "$o-cache" cuda:1`, then supply `--cache "$o-cache"` to the full benchmark on the same device. The cache checks the reader inputs, decoder, runtime, weights and prior output digests. The holdout can be recreated independently with `node "$v/eval/protocol.mjs" "$o-frozen"`. To audit controls before fitting, follow that with `node "$v/eval/inputs.mjs" ../recall66-work/eval "$o-frozen"` and pass `"$o-frozen" --prior` to the overlap audit in place of the release folder.

Each completed run contains the source and weight hashes, exact writer inputs, generated tokens, evidence, verified flags, displayed replies and grades. The audit writes `tables.md`, `legacy-pairs.jsonl` and `audit.json`. Each suite's `summary.json` has paired changes, gained and lost worlds, action counts and intervals. Use `--resume` only on an interrupted study with unchanged inputs. Smoke runs exercise the pipeline and carry no quality claim.
