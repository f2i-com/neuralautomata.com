# Recall 6 comparison

Run from the repository root after `npm ci` with Node ≥22.12. All fixtures are original synthetic conversations. No held-out transcripts, scores, generators or review sheets belong in the app archive.

| Stage | Command |
| --- | --- |
| Check construction, scoring and intervals without a model run | `node experiments/recall-six/eval/test.mjs` |
| Two development worlds per family, four modes and reverse replay | `npm run eval:recall-six -- --smoke` |
| Inspect the portable results | `node experiments/recall-six/eval/verify.mjs --smoke` |
| Generate cases only | `node experiments/recall-six/eval/fixtures.mjs --full --out checks/recall-six/full` |
| Complete study on CPU via Python | `npm run eval:recall-six -- --full` |
| Run a fresh comparison with the current app on CUDA | `npm run eval:recall-six -- --full --backend torch --device cuda:0 --out checks/recall-six/current` |
| Audit that run and export separate blind CSV sheets | `node experiments/recall-six/eval/verify.mjs --full --out checks/recall-six/current` |

Smoke uses the local SIMD WASM decoder and needs no Python or GPU. Allow several minutes for fresh WASM generation and candidate scoring. Full defaults to the CPU version of `batch.py` and requires Python with PyTorch, NumPy and tokenizers. `--backend torch --device cuda:0` enables acceleration on either split. `--backend wasm` can also run the full protocol, slowly. Use a different `--out` when changing backend, device, batch size or source. `--python` accepts another Python executable. Default output is `checks/recall-six/{smoke,full}`.

Repeat the **same command** to resume. A phase with matching inputs and a sealed output is reused. An interrupted backend resumes at the last complete batch on Torch or complete line on WASM. The runner recreates prompts, revalidates hashes and never appends extra trials to the denominator. The split and run manifests bind input data, code, model, tokenizer, WASM and settings. Keep output directories separate across runs. A mismatch requires a new directory. Add `--report` to score recorded phases without invoking a decoder. Incomplete phases count as missing, with nonzero exit status. An interrupted phase's intermediate responses only enter the report when its final output is sealed. Do not edit generated output in place.

## Study design

The event generator is independent of the runtime reader, planner, retrieval and verifier. It assigns each world, intervention, split and phrasing group before projecting English and labels. The original day examples are excluded. The paired sides keep the same question and two possible replies. A shuffled world order follows seed 6301. Each side rotates the mode order. A second pass reverses it with identical batch membership. A and C receive no state. B and D replay the same prior approvals independently. Each mode uses seed 0, the same scripted history, a complete suffix of up to 12 exchanges, a 160-token cap and up to 48 tokens reserved for evidence. Full-window A is a separate control.

The holdout contains 100 world pairs per family. Five factual families cover colour corrections and negation, temporary loan roles, implicit relation carry-over, visible chains and post-reset state. Of the 100 reset worlds, 75 require two or three reads and 25 need one. The sixth family reverses a request to listen or suggest a solution. The last request determines the action, so a last-action keyword can succeed on this family. Each factual family has 100 correct and 100 incorrect sides for first, last and most frequent mention across authored histories, including pre-reset events. Baselines only see permitted text, so abstentions and frequencies can differ after truncation. The audit checks exact, normalised, masked, delexicalised trigram Jaccard ≥0.8 and token overlap across development and holdout, including the controlled suffix. Collisions reject the candidate split. Structures deliberately repeat within a family. No independent human challenge is claimed.

For every main row there is a separate reverse record. The reverse check compares IDs, raw text, state, evidence, displayed answers and fingerprints. Reset counterfactuals also check that hidden changes cannot alter A or C. The 9,400 full-run controls are independent comparisons and add no primary observations.

| Condition | Scope | Intervention |
| --- | --- | --- |
| fullWindow | A, all 1,200 sides | Released full input truncation |
| off | A–D, all sides | No history, preserve the same approved state where allowed |
| noMemory | B and D, reset | No history and an empty new workspace |
| missing | B and D, reset | Preserve keys and metadata, remove cell replicas |
| kv | D, reset | Independent key-value map built from approved proposals, same lookup plan |
| shuffle | D, visible and reset | Reverse serialised proof order |
| goldPlan | D, factual only | Supply the intended query, use normal evidence access |
| goldEvidence | D, factual only | Supply the intended query and its full ordered facts to localise writer failures |

Twelve single-question stress worlds run separately. They cover conflicting reports, missing edges, false premises, incompatible facts, unsupported requests and unanswerability. The stress measure is a narrow refusal/clarification proxy. Checked responses require a clarification or unknown origin. A disabled feature is reported separately. Two four-turn open conversations feed each mode its own earlier raw replies. Neither diagnostic contributes to the paired score.

## Predeclared scoring

`score.mjs` defines all decisions. It accepts a whole unambiguous short answer or an explicit affirmative answer to the relevant question. It rejects empty replies, wrong values, clear denials and contradictory positives. Unresolved prose containing the target is pending review and fails the strict endpoint. A checked pass additionally needs a verified, matching value and acceptable displayed text. There is no credit for a corrected draft in raw accuracy. A correct raw answer where a fact was inaccessible is a guess. Unsupported and stale counts are conservative flags on explicit claims. Plan exactness compares anchor, relations, polarity, time and type. Path exactness compares ordered subject, relation and value triples. Rank-one recall uses required accessible cell steps as its denominator. Proposal precision and recall cover the scripted approval events.

Candidates are independently teacher-forced on the identical input with a fresh cache or separate causal batch row. Negative log likelihood uses all 4,096 logits. Loss starts at the first reply token and includes end marker 3. Prompt tokens and padding are excluded. The stored `nll` array is mean loss per reply token, so smaller is better. The matching answer must win strictly on both sides. Greedy generation excludes IDs 0, 1, 2 and 4, permits 3 to stop, and makes at most 96 choices. It finishes before candidate ranking. Candidate choices are absent from the free-generation token IDs.

The primary contrast is D minus B for raw paired success on the 75 post-reset multi-step worlds. A gain requires a wholly positive 95% paired percentile interval. Ten thousand resamples draw worlds with replacement and preserve both sides, modes and any repeated seeds. The interaction is (D − B) − (C − A) on exactly the same cases. Other comparisons are exploratory. Errors, missing records and unresolved sides cannot pass. `optimistic` allows every pending side to pass. Contrast bounds separately favour each arm. Any isolation failure, stale checked result, incomplete comparison or resource violation vetoes a default change. Browser and WASM ceilings also need the independent player checks.

## Files and interpretation

- `split.json` and `manifest.json` describe the schedule, predeclared rule, hashes and backend. `cases.jsonl` and `labels.jsonl` are separate. `collisions.jsonl` records rejected overlaps.
- `main.jsonl`, `reverse.jsonl`, `controls.jsonl`, `stress-results.jsonl` and `open.jsonl` preserve trial IDs, visible tokens, truncation, evidence, plans, revisions, settings, output tokens, text, checked provenance and timings. `stress.jsonl` contains inputs only. `*-requests.jsonl` and `*-responses.jsonl` are intermediate backend files.
- `results.json` gives denominators, contrast intervals, control scores, completion, coverage, status and earliest failure examples. `grades.jsonl` holds per-record scoring flags. `audit.json` adds support-stratified counts and primary discordant worlds. GPU times use amortised batch generation. Measure end-user latency separately.
- `ratings.jsonl` and `*-ratings.csv` are shuffled without mode or output-source labels. Keep `review-key.jsonl` away from raters. Judge action selection independently of style, contextual fit for open conversations, and entity, relation, time and polarity for factual answers. Leave all unreviewed items pending. Save annotated copies separately before rerunning.

## Reproduce or audit the recorded run locally

The archived comparison in `../recall6-work/eval/study` used the pre-guard application. The study was frozen before any held-out scores were inspected. During execution a CLI filename collision was corrected so stress replies and inputs use different files. The decoder reused only hash-matched response prefixes for main, reverse and control trials. Only the canonical `study` directory contributes observations.

An independent development review led to changes in stale-approval handling, denial checks and role constraints. The original run manifest remains immutable. The four pre-guard runtime modules are retained in `../recall6-work/eval/original`. In the shared workspace these audit commands require no regeneration.

```powershell
node experiments/recall-six/eval/verify.mjs --full --out ../recall6-work/eval/study --original ../recall6-work/eval/original
node experiments/recall-six/eval/recheck.mjs --full --out ../recall6-work/eval/study
```

The first command verifies hashes against the archived modules, checks each normalised record against its raw backend response and exports review sheets. The second rebuilds every permitted input with the current app and checks exact IDs, prompts, plans, evidence, revision, fingerprints, verification and checked text against the frozen records using their recorded raw replies. It writes `runtime-recheck.json`. Any difference has nonzero exit status. A changed input needs fresh inference before attributing an old score to new code.

To repeat or resume from the **current** checkout, use the CUDA or CPU command at the top and a fresh output directory. From then on use that identical command for resume. To reconstruct the **original** backend run, use a separate copy of the checkout at the recorded revision with the implementation, replace only `core.mjs`, `memory.mjs`, `language.mjs` and `resolve.mjs` inside its `experiments/recall-six` with those archived originals, then run `npm run eval:recall-six -- --full --backend torch --device cuda:0 --out checks/recall-six/original`. The archived run used Node 24.19.0, PyTorch 2.11.0+cu128 and a batch size of 64 on an RTX 5090. An identical output directory and contract will resume sealed phases. Preserve the recorded directory as evidence.

### Post-study guard checks

For exact hash verification on a clean copy, the study checkout already had one local change to `experiments/recall-conversation/story/board.mjs`. Only the declaration `async function scorer(runtime){` had become `export async function scorer(runtime){`. The new app never imports that export. A base checkout builds byte-identical packages without it. For archival verification in a **disposable copy only**, reproduce that one export with LF line endings. The expected board digest is `b06907c46387826f085ff2c3622328e591b9f78445c1c0ea150b8fc0c16aa5b0`. The source overlay deliberately leaves that prior edit alone. A fresh evaluation can use the clean base as it stands.

All 19,080 rows matched after the development fixes. See `runtime-recheck-before-hearsay.json`. The frozen stress run still recorded a failure on `stress-6`. The statement “Rene lives in Cairo.” was followed by “Gina heard that Rene lives in York.” C and D verified Cairo despite the unresolved conflict. Their frozen checked refusal count remains 11 of 12.

The subsequent app fix recognises this indirect report. Rechecking every trial changed exactly two inputs and checked outputs, both on `stress-6`, so `recheck.mjs` intentionally returns a nonzero comparison status for the final app against this archive. The other 19,078 rows matched. Confirm the two changes in `runtime-recheck.json`, then use this separate regression command.

```powershell
node experiments/recall-six/eval/poststudy.mjs --full --out ../recall6-work/eval/study --device cuda:0
```

The new C and D prompts each used 41 tokens, down from 50. Fresh greedy inference returned “It is in York.” Both checked replies now ask “Which city for Rene should I use, Cairo or York?” The post-study diagnostic writes `../recall6-work/eval/post-study/regression.jsonl`, preserves the frozen measurements and adds no independent observations.
