# Recall 6.1 · A matched writer comparison

The question is whether changing the packed writer improves **both** generated answers in a world where one important fact changes. Use the same retrieval, graph, history, scorer, question and prompt IDs for both writers. The focal comparison is 6.1 minus 6 in D on 75 paired post-reset relationship questions. The original D minus B comparison remains available within each writer. Other contrasts are exploratory. This is a repeat evaluation on known synthetic tasks. It is not a new blind test of general language ability.

## Test the currently installed writer

From the site root, with Node 22.12+, Python 3.11, PyTorch, NumPy and tokenizers, use the installed `v61/recall.bin` and `v61/writer.json` together. After `npm ci` and `npm run build`, the CPU smoke test exercises both packed writers and 12 development pairs per writer. The optional parity step independently executes 96 greedy generations and 192 complete candidates on the app's WASM decoder.

```powershell
$bench = 'experiments/recall-six/v61/eval'
node "$bench/run.mjs" --smoke --device cpu --out checks/recall-six-one/smoke/installed
node "$bench/parity.mjs" checks/recall-six-one/smoke/installed
```

A full study compares 600 worlds. It creates the original run in a sibling `original` directory unless one exists. Pass `--baseline` to name it explicitly. For CPU replace `cuda:1` with `cpu` in a fresh pair of directories. CPU execution is considerably slower.

```powershell
$bench = 'experiments/recall-six/v61/eval'
$study = 'checks/recall-six-one/full'
node "$bench/run.mjs" --full --device cuda:1 --out "$study/installed"
node "$bench/compatibility.mjs" "$study/installed"
node "$bench/evidence.mjs" "$study/original" "$study/installed"
```

The recorded run used `$study = '../recall61-work/eval'`. We started the original arm separately with `node experiments/recall-six/eval/run.mjs --full --backend torch --device cuda:1 --out ../recall61-work/eval/original`. The CPU run used `../recall61-work/eval/smoke`. Repeat a command unchanged to resume. Sealed input hashes, model and backend metadata are checked. A partially written response batch is repeated. Keep assessed copies of rating sheets elsewhere, since the verification step regenerates the pending sheets. Choose fresh directories for different weights, source, batch sizes, software or hardware.

The optional prompt-overlap audit needs the authorised local practice file used by training. The regular evaluation does not need it. It reconstructs both adaptation splits, checks source and data digests, and records only matching test identifiers. NFKC normalization retains user, assistant and end markers, folds case and strips punctuation. The sensitivity analysis drops an entire world across modes if any main input on either side matched. Neither analysis audits the pretraining corpus, paraphrases or semantic overlap.

```powershell
python -B "$bench/overlap.py" --baseline "$study/original" --out "$study/installed-audit"
node "$bench/sensitivity.mjs" "$study/original" "$study/installed" "$study/installed-audit"
```

## Controls and audit trail

- The [unchanged Recall 6 protocol](../../eval/README.md) defines the family splits, all controls, decoding, likelihood masking and deterministic scoring. Both writers see the same 12-exchange limit, 160 input tokens, up to 48 evidence tokens and 96 output choices. The original arm uses the current Recall 6 guards, including the indirect-report fix. The archived earlier stress score predates that fix.
- Each arm runs 4,800 main, 4,800 reverse, 9,400 control, 48 stress and 32 open turns. For scripted turns the request file hashes must match. The 6.1 writer reads token IDs only. Candidates enter a separate rank computation after generation. The checker receives the new output and the fixed evidence. No original reply is substituted. Natural trajectories have their own previous raw replies and are scored separately.
- Every prepared prompt, approved workspace and checked answer is reconstructed independently by the original stateful replay, including the missing-cell and key-value conditions. A mismatch stops evaluation. A separate compatibility check exercises the app’s conversational routing on main, stress and open inputs. The intervention controls manipulate internals and stay outside that check.
- Greedy raw success requires two unambiguous correct answers per world. A missing, wrong, contradictory, ambiguous or empty answer fails. Optimistic sensitivity credits pending sides separately. Candidate likelihood and checked responses have separate outcomes. Explicit wrong and unsupported assertions are conservative lower bounds. An inaccessible answer can be guessed. Every interval uses 10,000 paired bootstrap draws of whole worlds. A gain requires a strictly positive lower limit. Sampled B and D results use seeds 17, 29 and 43, temperature 0.88 and top-p 0.92. The paired estimates average repeated seeds within each world.
- Both backends reconstruct FP32 matrices from their own checked packed weights. They use the same frozen inference kernels with TF32 disabled. As a loader control, 64 original requests passed through both loaders with identical generated IDs, text and candidate losses on CUDA. The study uses amortised batch timings. The trained arm leaves scripted lookup duration unset because it replays fixed prompts.
- Inspect `trained/writer-comparison.json` for paired changes, improved and regressed worlds, checked origins and sensitivity. Each directory also includes `results.json`, `grades.jsonl`, raw records, independent `runtime-recheck.json`, manifests and `audit.json`. The `sampling` folders are separate. Ratings stay pending. Keep review keys separate from blind sheets.

## Reproduce both checkpoints independently of the installed app

The first 6.1 writer, SHA-256 `f35a9d3b9317b876f2002f7d83a99db28eec420f763e153a11e5d7bb4c20375d`, remains in `../recall61-work/training`. Its records are in `../recall61-work/eval/trained`. To evaluate packed writers outside the installed app, use the isolated runner below. Only an initial trusted control study is required. The runner stages evaluator dependencies, writer assets and a private copy of the original control records in a sibling folder ending in `-runtime`. These directories contain local models. Exclude them from any result bundle. No database is used.

The refined writer is an exploratory pilot, SHA-256 `cbdb9becb6e4e5f01f8fe75fa3d166d9e2e6d3981a7762775da68d282ac43ad0`, under `../recall61-work/robust`. Its curriculum was motivated by inspecting the first writer's order failures. Its records are in `../recall61-work/eval/candidate`. The top-level app always uses the installed `writer.json` and `recall.bin`. Never resume a previous writer's directory with a different one installed. The separate commands below reproduce both arms against one original baseline without changing the installed model.

```powershell
$bench = 'experiments/recall-six/v61/eval'
$study = 'checks/recall-six-one/reproduction'
$first = '../recall61-work/training'
$pilot = '../recall61-work/robust'
node experiments/recall-six/eval/run.mjs --full --backend torch --device cuda:1 --out "$study/original"
node experiments/recall-six/eval/verify.mjs --full --out "$study/original"
node experiments/recall-six/eval/recheck.mjs --full --out "$study/original"
node experiments/recall-six/sample.mjs "$study/original" cuda:1
node "$bench/candidate.mjs" --full --device cuda:1 --writer $first --baseline "$study/original" --out "$study/trained"
node "$bench/candidate.mjs" --full --device cuda:1 --writer $pilot --baseline "$study/original" --out "$study/candidate"
node "$bench/pilot.mjs" "$study/trained" "$study/candidate"
python -B "$bench/overlap.py" --writer $first --baseline "$study/original" --out "$study/audit"
node "$bench/sensitivity.mjs" "$study/original" "$study/trained" "$study/audit"
python -B "$bench/overlap.py" --writer $pilot --baseline "$study/original" --out "$study/candidate-audit"
node "$bench/sensitivity.mjs" "$study/original" "$study/candidate" "$study/candidate-audit"
```

The last four commands need local training data. The refinement audit also verifies the filtered rehearsal source and reproduces the exact extra token sequence digest. The CPU development check uses the same isolated command with `--smoke --device cpu` and a matching control. For faster WASM checks one can append a worker count from 1 to 8 to the parity command. The recorded pilot used 6 workers.

```powershell
$small = 'checks/recall-six-one/smoke'
node "$bench/candidate.mjs" --smoke --device cpu --writer $pilot --baseline "$small/original" --out "$small/robust"
node "$small/robust-runtime/$bench/parity.mjs" "$small/robust" 6
```

## First 6.1 checkpoint

The two-epoch adaptation improved raw D success from 72/500 to 491/500, a paired increase of 83.8 percentage points [80.6, 87.0]. D after reset improved from 1/75 to 74/75 on relationship paths, +97.33 points [93.33, 100]. The 6.1 within-writer contrast against direct memory alone was +98.67 points [96, 100]. The separate sampled D result rose from 1/225 to 217/225, +96 points [92.44, 98.67]. All 96 CPU development outputs matched WASM text and IDs. The 192 candidate scores differed by at most 0.00000663 mean negative log likelihood.

| Measure | Original | First 6.1 |
| --- | ---: | ---: |
| A raw / 500 | 4 | 65 |
| B raw / 500 | 8 | 90 |
| C raw / 500 | 67 | 392 |
| D raw / 500 | 72 | 491 |
| D checked / 500 | 500 | 500 |
| D candidate wins / 500 | 236 | 218 |
| D candidate wins on hidden paths / 75 | 55 | 24 |
| D raw ordered visible and reset / 200 | 5 | 198 |
| D raw reversed visible and reset / 200 | 5 | 28 |
| D raw stress refusals / 12 | 0 | 3 |
| D verbatim last evidence sentence / 1,000 | 9 | 835 |

**The ordering control exposes a shortcut.** A post-hoc baseline copying the last complete sentence from D's supplied evidence passed 500/500 on standard order. It had no access to gold labels when choosing its text. Of 150 hidden multi-step replies, the first 6.1 writer copied that sentence verbatim 148 times. Reversing the evidence order caused a large decline. Candidate ranking dropped 41.33 points [−53.33, −29.33] on the same 75 hidden paths. The automatic scorer sent 15 D replies for review. A recurring issue is using the expected value with a different subject. For example, the writer said “Zara has a cat.” when the checked fact said “Theo has a cat.” All such replies remain failures in the strict endpoint. The checked result uses a separate safeguard.

The old and first 6.1 writers had no candidate input differences on any scripted row. A separate 4,880-row conversational route replay on the first trained writer preserved all input token IDs, evidence and factual displays. Four open turns changed their displayed reply when “I had a difficult day at work.” was handled as conversation. Status and origin labels changed on some requests. Human assessment of the wording remains pending. No exact or normalized main, control or stress prompt matched the regenerated 151,984 adaptation or 3,000 development prompts.

## Exploratory refinement

An extra epoch used 105,493 examples including reordered supporting facts, distractors, social replies and local chat rehearsal. Its main benefit was resilience when the supporting sentence appeared earlier. The pilot also lost some standard-order accuracy. These are paired observations on previously inspected tasks. A fresh independent test would be needed to estimate how well the improvement transfers.

| Outcome | Original 6 | First 6.1 | Refined 6.1 |
| --- | ---: | ---: | ---: |
| Raw A / 500 | 4 | 65 | 61 |
| Raw B / 500 | 8 | 90 | 86 |
| Raw C / 500 | 67 | 392 | 387 |
| Raw D / 500 | 72 | 491 | 484 |
| D after reset with multiple links / 75 | 1 | 74 | 72 |
| D sampled on multiple links / 225 | 1 | 217 | 203 |
| D original evidence order / 200 | 5 | 198 | 190 |
| D reversed evidence order / 200 | 5 | 28 | 156 |
| D checked / 500 | 500 | 500 | 500 |
| D strict candidate wins / 500 | 236 | 218 | 206 |
| D candidate wins on hidden paths / 75 | 55 | 24 | 32 |
| D verbatim final evidence sentence / 1,000 | 9 | 835 | 809 |
| D raw stress refusals / 12 | 0 | 3 | 4 |

**Against the original writer**, the refinement gained 82.4 percentage points [79.0, 85.8] on the 500 D pairs and 94.67 points [89.33, 98.67] on the 75 hidden relationship pairs. Candidate selection fell 6.0 points [−10.8, −1.0] overall. Within the refined checkpoint, B managed 0/75 on the hidden chains it could not access. D gained 96 points [90.67, 100] over B. Both B and D passed all 25 direct reset pairs. The key-value alternative equalled the grid's 97 raw passes on 100 reset pairs. Deleting all replicas removed all reset passes.

**Against the first 6.1 checkpoint**, the refinement gained 64 points [57.5, 70.5] on reversed evidence, with a 4-point loss [−7.0, −1.5] on the same 200 worlds in ordinary order. The entire 500-pair raw change was −1.4 points [−2.8, 0]. The 75-pair multi-step change was −2.67 [−6.67, 0]. The sampled result declined 6.22 points [−11.56, −1.78]. Reversing evidence still costs the refined writer 17 points [−22.5, −12]. These tradeoffs matter for model choice.

The refined D writer produced 972 clear successes, 20 pending and eight failures on 1,000 factual sides. For instance it generated “Anya borrowed the map.” when the evidence supported “Enid borrowed the map.” The display guard accepted 809 drafts verbatim and supplied 191 literal answers. No unsupported or stale checked assertions were flagged on 14,200 scripted main and control cases. A 4,880-row replay of the conversational route preserved the prompt IDs and evidence. All three arms completed 19,080 trials and 900 separately sampled replies apiece with zero reverse-order or hidden-swap violations. Blind review remains pending, including the refined arm's 674 factual, 3,600 action and 64 conversation ratings.

The extra curriculum reproduced its recorded digest. No exact or normalized test prompt matched the combined adaptation or development prompts. The refined CPU smoke and WASM parity passed 96/96 text and token comparisons with maximum loss discrepancy 0.00000880 over 192 candidates. The staged candidate runtime has no downloadable app, so its recorded archive size is null. Check final app measurements separately.

Initial 6.1 versus original (`eval/trained/writer-comparison.json`) · Refinement versus original (`eval/candidate/writer-comparison.json`) · Refinement versus first 6.1 (`eval/candidate/vs-trained.json`) · Copying analysis (`eval/candidate/evidence-copy.json`) · Prompt overlap (`eval/candidate-audit/overlap.json`) · WASM parity (`eval/smoke/robust/wasm-parity.json`)
