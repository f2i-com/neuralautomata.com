# Running and reproducing Recall 7.0

## Try the app

[Open the local demo](http://127.0.0.1:4211/softn/#recall-seven) or import `recall-seven.softn` in the local SoftN player. The app bundles its weights, tokenizer and ZIPP WebAssembly decoder. The browser needs WebAssembly SIMD support. There is no inference server. See [the player guide](PLAYER.md) for sample messages and switch comparisons.

The source ZIP is an overlay. Extract `Recall-7.0-source.zip` over a clean checkout of the website at `9891348b86dd8b05bfed245b33b111a105bec95d`, keeping paths and LF endings. It includes the earlier local releases starting at 6.4. These PowerShell commands run from the site root.

```powershell
npm ci
npm run build
npm run test:recall-seven
npm run test:recall-six-nine
npm start -- 4211
```

To undo the overlay in a disposable checkout, restore the previous contents of changed files from `pre-7.0.zip`. For files whose previous digest is null in `changes.json`, remove only new files whose current hash still matches the manifest. Then rebuild. The 6.9 app also remains available independently.

## Recreate training

The installed writer is ready for inference. Training requires the local diffusion-chat files, working directories from 6.5 to 6.9, including the filtered pool from 6.9, and the full-precision 6.9 master state. These private inputs are excluded from the archives. This is a continuation of the project's model. It does not import an outside model's weights. Some local training files contain distilled conversations.

The run used Python 3.11.6, NumPy 2.4.3, tokenizers 0.22.2, PyTorch 2.11.0+cu128 and Node 24.19.0 on Windows. One RTX 5090 trained the model, and a second independently scored checkpoints. Exact floating point results can depend on the device and library versions. Keep the original working directories unchanged and use a new destination.

```powershell
$env:PYTHONUTF8='1'
$v='experiments/recall-six/v70'
$d='../recall70-reproduction'
node "$v/eval/protocol.mjs" "$d/eval"
python -B -u "$v/passages.py" --root ../diffusion-chat/data --out "$d/passages" --workers 12
python -B -u "$v/guard.py" .. "$d"
python -B -u "$v/dedup.py" .. "$d"
python -B -u "$v/sustain.py" .. "$d"
python -B -u "$v/curriculum.py" .. "$d"
python -B "$v/reuse.py" .. "$d"
python -B -u "$v/train70.py" --base ../recall69-work/train/learned --data "$d/data" --out "$d/train/learned" --device cuda:0 *> "$d/learned.log"
python -B "$v/audit-tokens.py" "$d"
```

The 448 test messages were fixed before the new data were assembled. The scripts hash the inputs, guard the evaluation prompts, retokenise local English passages, deduplicate prefixes within this round and record the training order. Each row is consumed once. The counts include context and answers, with no padding. The token audit independently reconstructs the mapping between the JSON and binary files, label boundaries, phases and update order. The reuse audit compares literal examples and 13-token windows to training files from 6.5 through 6.9. It includes conversation markers and common phrases.

The training schedule uses seed 700137 and a fresh AdamW optimiser over the previous full-precision weights and scales. The forward pass uses ternary linear layers from the first update. Maximum learning rates are 0.0000048 for weights and 0.00028 for the learned scales. Legacy examples tagged `old` use 15% label loss plus 85% distillation from the project's frozen earlier writer, with temperature 2. The remaining examples use label loss. We always take the last update. Intermediate scores do not select a checkpoint.

To recreate the learning curve, run `python -B -u "$v/trajectory.py" "$d" cuda:1` in another terminal after the first logged update and before step 253. Reassign the same `$v` and `$d` variables there. The monitor reads the rolling checkpoint after each selected save. Preserve a copy of the first phase boundary state as `trajectory/opening.pt` if starting the monitor later. The monitor can be omitted when only reproducing the final writer. The trainer supports `--resume` from the last completed save with an unchanged recipe.

Use `python -B "$v/install.py" "$d/train/learned"` only in a disposable overlay with the two 7.0 exports `writer.json` and `recall.bin` absent. The installer checks the full run, source hashes, decoder and packed files before staging. It refuses to overwrite an existing installation. Rebuild after installing.

## Evaluate the weights

See [the main protocol](BENCHMARK.md) for the conversation and fact tests. Run its full study under `$d/eval/release`. The following checks compare the same 2,022 reference examples across five sets and five packed models. Prior-model outputs are checked against the 6.9 archive. The second command below uses the current installation and does not modify memory.

```powershell
python -B "$v/../v66/scale-check.py" "$d/train/learned" "$d/parity"
node "$v/context-test.mjs"
python -B "$v/language70.py" --device cuda:0 --data "$d/data" --prev ../recall65-work --prior ../recall69-work --held ../diffusion-chat/data/conv_eval.jsonl --writer "$d/train/learned" --out "$d/language"
python -B "$v/language-audit.py" --data "$d/data" --prev ../recall65-work --prior ../recall66-work --last ../recall67-work --previous ../recall68-work --recent ../recall69-work --held ../diffusion-chat/data/conv_eval.jsonl --out "$d/language"
```

To run the slow overlap scan in advance, add `--scan-only "$d/mask.json"` to the audit command. After scoring, rerun with `--use-scan "$d/mask.json"` in its place. The program checks hashes of the underlying datasets and of each evaluation request and answer.

For the remaining diagnostic studies, run [the memory checks](AUXILIARY.md) with folders `topics`, `copy` and `spans`, and the [paired advice study](tips/METHOD.md) under `tips`. Use the same work root `$d` throughout. The blind form combines the three comparison sheets after both the main and advice runs finish.

The initial comparison uses `chat.mjs`. The final player imports `review.mjs` to restore ordinary response checking and screen repeated phrases. These commands run the post-study checks and a separate first-follow-up experiment. Use new output folders. The last command decodes the three alternatives for each of 32 messages. Do not treat the alternatives as runs of the full conversations.

```powershell
node "$v/review-test.mjs"
node "$v/eval/review.mjs" "$d/eval/release" "$d/eval/review"
node "$v/replay-tips.mjs" "$d"
node "$v/focus.mjs" "$d" cuda:0
```

| Asset | SHA-256 |
|---|---|
| Training rows | `393eaff1aef9e25072156d49b21333bd9a5722c5d377ce498ddb20540b444c28` |
| Writer | `31ba0a125a9d12f6a804c665484a3bc9867c37c48470a372d8691327a789fba4` |
| Shared ZIPP decoder | `0318610ec9220d995face16ab7de18bd3c8fdb4d33d91399fc2f8cf5e8858097` |
| Final app | `d898c7bdaad52c143c69a1458831483ab8a61b61866fe1e7a370594ccd9c58ba` |

## Inspect the evidence

The four HTML files can be regenerated from the evidence ZIP without training or inference. Extract it into an empty directory and set `$d` to its path. Keep the filenames together so that the conversation viewers link to each other.

```powershell
python -B "$v/transcripts.py" "$d" "$d/Recall-7.0.html"
python -B "$v/compare.py" "$d" "$d/Recall-7.0-pairs.html"
python -B "$v/progress.py" "$d" "$d/Training-7.0.html"
python -B "$v/reviewer.py" "$d" "$d/Review.html"
```

Give raters only `blind-review.zip`. They can open `Review.html` offline, save a separate JSONL file for each of three studies and load a partially completed file to resume. The separate evidence archive contains version keys. Automated metrics and examples do not establish human preference. `SHA256SUMS.txt` in the delivery covers the archives, viewers, app and reports.

The guided bread and photography chats under `walkthrough/` are development examples. They use the 7.0 reader with different writer checkpoints. Run `node "$v/samples.mjs" "$d" --watch` alongside the trajectory monitor to regenerate them from the locally saved checkpoint exports. Those exports are excluded from the evidence ZIP.
