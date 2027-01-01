# Recall 6.6 writer benchmark

## The question

Does training on the expanded mix improve the words produced by the packed ternary writer? How much does the choice of quantization schedule change the answer?

The candidate learns a scale per 128 weights and gradually moves onto the ternary grid. The matched control trains on a fixed grid throughout. Both start from the same 249,073,920-parameter parent, see the same batches and run to the preselected final update. This comparison measures the two changes **together**. It cannot isolate their individual effects. Comparisons with 6.5 also differ in data and training. Compact is a smaller model.

## Factual recall

The candidate answered both sides of **482 of 500** Combined pairs before checking. All five writers reached 500 after checking. Readers of the demo see the checked response, so the draft gain does not increase the final score on this test. The improvement depends on having the right evidence in the prompt. Without augmentation (A), the candidate dropped from 153 to 150 pairs relative to 6.5 ternary.

| Reference writer | Draft pairs | 6.6 gains / losses | Change in percentage points | 95% paired interval |
|---|---:|---:|---:|---:|
| 6.5 ternary | 447 | 36 / 1 | +7.0 | +4.8 to +9.4 |
| 6.6 fixed grid | 449 | 34 / 1 | +6.6 | +4.4 to +9.0 |
| 6.5 Q4 | 456 | 27 / 1 | +5.2 | +3.2 to +7.2 |
| 6.5 Compact | 460 | 23 / 1 | +4.4 | +2.6 to +6.4 |

Both readers gave the same Combined totals. Of the five groups of 100 pairs, the candidate passed 96 polarity, 100 role, 88 reference, 99 visible and 99 reset. The older ternary writer passed 80, 89, 88, 94 and 96 respectively. Unresolved grades count as failures. If every pending draft passed, the candidate would reach 486 pairs and the highest older control would reach 467. No checked grades were pending in this test.

## Results by task

Each cell gives **draft / checked** successes with counts in the third column. Mode A has no checker. The app row repeats Combined with the app reader. The last eight rows use conversations. They omit the 90 context statements that have no scored target.

| Suite | Task | Count | 6.5 Compact | 6.5 Q4 | 6.5 ternary | 6.6 fixed | 6.6 learned |
|---|---|---:|---:|---:|---:|---:|---:|
| Original | A | 500 pairs | 164 / – | 159 / – | 153 / – | 155 / – | 150 / – |
| Original | B | 500 pairs | 189 / 25 | 184 / 25 | 178 / 25 | 180 / 25 | 175 / 25 |
| Original | C | 500 pairs | 362 / 400 | 358 / 400 | 351 / 400 | 353 / 400 | 383 / 400 |
| Original | D | 500 pairs | 460 / 500 | 456 / 500 | 447 / 500 | 449 / 500 | 482 / 500 |
| App | D | 500 pairs | 460 / 500 | 456 / 500 | 447 / 500 | 449 / 500 | 482 / 500 |
| 6.4 | names | 100 pairs | 81 / 100 | 81 / 100 | 80 / 100 | 79 / 100 | 86 / 100 |
| 6.4 | wording | 100 pairs | 82 / 71 | 81 / 71 | 81 / 71 | 81 / 71 | 85 / 71 |
| 6.4 | intent | 100 pairs | 58 / 92 | 57 / 92 | 34 / 76 | 54 / 92 | 53 / 92 |
| 6.4 | reasoning | 100 pairs | 89 / 100 | 88 / 100 | 87 / 100 | 89 / 100 | 90 / 100 |
| 6.4 | narrative | 100 pairs | 71 / 100 | 76 / 100 | 71 / 100 | 69 / 100 | 73 / 100 |
| 6.5 | binding | 32 pairs | 17 / 32 | 15 / 32 | 16 / 32 | 16 / 32 | 15 / 32 |
| 6.5 | ambiguity | 32 pairs | 1 / 32 | 1 / 32 | 4 / 32 | 3 / 32 | 2 / 32 |
| 6.5 | social | 32 pairs | 18 / 32 | 24 / 32 | 23 / 32 | 29 / 32 | 30 / 32 |
| 6.5 | retention | 32 pairs | 32 / 32 | 32 / 32 | 32 / 32 | 32 / 32 | 32 / 32 |
| 6.6 | farewell | 32 pairs | 27 / 32 | 32 / 32 | 32 / 32 | 24 / 24 | 24 / 24 |
| 6.6 | request | 32 pairs | 3 / 20 | 2 / 27 | 3 / 22 | 2 / 16 | 13 / 26 |
| 6.6 | rephrase | 32 pairs | 24 / 27 | 25 / 27 | 21 / 27 | 22 / 27 | 23 / 27 |
| 6.6 | path | 32 pairs | 15 / 32 | 17 / 32 | 11 / 32 | 12 / 32 | 17 / 32 |
| Same history | social | 40 turns | 11 / 12 | 15 / 15 | 14 / 13 | 12 / 13 | 13 / 13 |
| Same history | control | 24 turns | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 |
| Same history | novel | 48 turns | 48 / 36 | 48 / 36 | 48 / 36 | 46 / 36 | 43 / 36 |
| Same history | long | 18 turns | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 |
| Own history | social | 40 turns | 11 / 12 | 15 / 15 | 14 / 13 | 13 / 15 | 15 / 15 |
| Own history | control | 24 turns | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 |
| Own history | novel | 48 turns | 48 / 36 | 48 / 36 | 48 / 36 | 46 / 36 | 43 / 36 |
| Own history | long | 18 turns | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 |

The candidate improved the 6.6 question-versus-advice test from 3 to 13 raw pairs against the earlier ternary writer. It still needed 20 instruction repairs in those 64 turns. Six displayed replies missed the topic requirement. In the farewell test, the eight lost pairs all failed because “Thanks for chatting.” lacks a sign-off in the scorer's frozen word list. It can be a reasonable closing. We kept the original scores.

On 12 of 64 path questions the evidence prefix would have exceeded the reader's reserved input budget. Each writer received the question with history alone. Each scored 0 of 12 on those drafts. The checker retained the evidence and gave all 12 supported answers. All five writers also missed the same five reworded city pairs after checking. This points to limits of the evidence path. The candidate's 43 of 48 raw novel answers trail the earlier ternary writer's 48. This is one reason to keep natural-language generalization an open question.

## Follow-up on premature goodbyes

The primary study freezes the original 6.5 reader and display logic. After observing sign-offs in response to factual statements, we separately tested the 6.6 app's narrow display correction. This is an exploratory follow-up on the same cases. It changes the acknowledgement only if the message contains supported fact clauses, there is no question or departure cue, and the action is to acknowledge. It leaves the draft and memory intact. The sign-off count includes explicit farewell phrases and a bare “Thanks for chatting.”

| Sample | Original draft / display sign-offs | App draft / display sign-offs | App corrections | Changed drafts / displays across 220 turns |
|---|---:|---:|---:|---:|
| 90 context statements, same history | 19 / 19 | 19 / 0 | 19 | 0 / 19 |
| 90 context statements, own history | 21 / 21 | 20 / 0 | 20 | 9 / 25 |

In the second rollout, earlier display changes yielded 47 different token inputs. No score changed among the 130 scored turns in either comparison. Every checked fact, verified flag and evidence set was identical. Sign-offs on social turns remained at 4 of 40 with shared history and 5 of 40 with independent history. All 2,512 fixed app requests reproduced the same inputs, evidence, drafts and displayed replies when replayed through the new guard. These include 1,000 Combined rows, 1,000 from 6.4, 256 from 6.5 and 256 from 6.6. The original modes A–D run in the original engine and never call this guard.

## Checks

The CPU smoke run covered 210 rows across five writers. The main run used Node 24.19, Python 3.11.6 and PyTorch 2.11.0+cu128 on an RTX 5090, batch 48 and TF32 disabled. It produced 34,760 records, zero decoder errors, zero stale results and zero answers marked as incorrectly verified by the automated graders. All 13,428 comparable archived control records reproduced their input IDs, history, evidence, tokens, status, display and verification. The installed WASM gave the same greedy tokens and text as the benchmark on 12 prespecified examples. This is a spot check. The main benchmark uses a PyTorch decoder on the packed exports. It does not measure browser throughput.

The candidate export SHA-256 is `22e3b50e9102d4e8b58751a43c892015244287de66e7167799f15507d430522b`. The matched fixed-grid export SHA-256 is `196b31d985805c8051dd20df040a8253862e9b0eaeaec9ac073f511e6a2a57f7`.

Across 3,875 distinct writer inputs, no full dialogue prompt matched the new training or development rows exactly or after case and punctuation normalization. Four matched after additionally masking likely names and places. Including the separate guard replay increased the distinct count to 3,905 with the same overlap counts. No normalized question of four or more words appeared verbatim in the sampled prose. Some individual questions in earlier suites recur in training. None of the four new families' final questions did. Between training and development there were zero exact and eight normalized full-dialogue overlaps. These checks cover this round's data. They do not establish independence from every earlier training corpus or exclude shared templates.

## Design

* The primary measure is the unchanged Combined (D) test from Recall 6. A pair passes only if the **draft** is correct in both versions of a world. Each question stays fixed while a relevant fact changes. All 500 pairs count. Checking, source lookup and deterministic repairs are reported separately.
* The reference reader runs modes A–D. The 6.5 reader used by the app repeats D on the same 500 pairs, then runs the 6.4, 6.5 and new 6.6 challenges. All fixed comparisons assert identical writer input IDs, history and evidence across models. Each decoder receives only the packed weights and input token IDs. Generation is greedy with a 96-token limit.
* The new challenge was fixed before training. Its SHA-256 is `01bc832f0079913e909ce5eee25fdc1bd10e0c07ef6241f37f78d0d8fdb1e275`. Each of four families has 32 pairs. They contrast listening and closing a chat, a question and one tip, reworded home-city queries with a distracting visit, and one to three friendship links with swapped endpoint cities. The existing 6.5 scorer checks the city, person and source offsets for rewording, and the chain and endpoint evidence for paths. No checkpoint selection uses these scores.
* In 88 scripted conversations each model first sees the same Compact replies in its history. A separate rollout feeds each model its own displayed replies. The audit reconstructs all 220 turns per model and checks the histories. Of these, 90 are context only. Conversation counts use individual turns. Different histories in the rollout can amplify an early mistake.
* Uncertainty uses 10,000 paired bootstrap samples of worlds with seed 62905. The interval spans the 2.5th to 97.5th percentiles of the change in percentage points. The same synthetic templates recur and the main comparison uses one training seed. These intervals describe variation across these test worlds only. See the [separate repeat](README.md) for a second shuffle seed on the primary task and language tests. Secondary comparisons are exploratory.
* Social probes check words, length, punctuation and simple action cues. The chat score checks for a topic word, enough content and at least one fresh word. A plausible reply can fail and a clumsy one can pass. **Human ratings are pending.** To review, give raters only `blind.jsonl`, keep `private-key.jsonl` separate and lock their judgments before joining by ID. The 2,160 shuffled rows include the history, question and displayed reply for the social tests in each challenge and the independent conversations. They cover the original comparison before the follow-up.

## Reproduction

Run from the site root after exporting both variants. Choose a fresh output directory. The benchmark defaults to the installed 6.6 writer. Pass `--writer ../recall66-work/train/learned` to evaluate the exact export before installing. The full run works without previous study folders or a cache. The optional archive audit below uses those previous runs.

```powershell
$v = "experiments/recall-six/v66"
$out = "../recall66-work/eval/replay"
node "$v/benchmark.mjs" --smoke --device cpu --out "$out-smoke" --static ../recall66-work/train/static
node "$v/benchmark.mjs" --full --device cuda:1 --out "$out" --static ../recall66-work/train/static
node "$v/eval/audit.mjs" "$out" ../recall65-work/eval
python -B "$v/eval/check_data.py" ../recall66-work/data "$out"
node "$v/eval/parity.mjs" "$out"
node "$v/eval/app.mjs" "$out" "$out-app"
python -B "$v/eval/check_data.py" ../recall66-work/data "$out" --app "$out-app"
```

Omit the last argument to `audit.mjs` to audit a fresh run alone. The parity check requires the installed writer and WASM. A CPU smoke run exercises each path and carries no quality claim. The full run writes study and hardware manifests, raw token traces, grades, a per-suite summary with gained and lost world IDs and paired intervals, and a compact `complete.json`. Use `--resume` only with an unfinished run and unchanged inputs.

The final two commands test the installed app on the original device, using the same candidate, then audit the additional inputs. Keep the follow-up in its own folder. The script checks the primary study hashes, regenerates replies for changed token sequences and replays unchanged drafts through the installed reader. It writes separate histories, scores and sign-off counts.

To prepare the three historical writers while training runs, first use `node "$v/eval/precompute.mjs" ../recall65-work/eval/guarded "$out-cache" cuda:1`. Supply `--cache "$out-cache"` to the full benchmark on the same device. Cache keys include exact token IDs. Manifests bind the weights, device, software and decoder. The app still rebuilds each turn and checks its output. The cache covers fixed requests. Diverging histories are decoded as needed.
