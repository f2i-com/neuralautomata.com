# Running and reproducing Recall 7.1

## Try the app

[Open the local demo](http://127.0.0.1:4212/softn/#recall-seven-one) or import `recall-seven-one.softn` in the local SoftN player. The app bundles its weights, tokenizer and ZIPP WebAssembly decoder. The browser needs WebAssembly SIMD support. There is no inference server. See [the player guide](PLAYER.md) for sample messages and switch comparisons.

The source ZIP is an overlay. Extract `Recall-7.1-source.zip` over a clean checkout of the website at `9891348b86dd8b05bfed245b33b111a105bec95d`, keeping paths and LF endings. It includes the earlier local releases starting at 6.4. These PowerShell commands run from the site root.

```powershell
npm ci
npm run build
npm run test:recall-seven-one
npm run test:recall-seven
npm start -- 4212
```

To undo the overlay in a disposable checkout, restore the previous contents of changed files from `pre-7.1.zip`. For files whose previous digest is null in `changes.json`, remove only new files whose current hash still matches the manifest. Then rebuild. The 7.0 app also remains available independently.

## Recreate training

You can use the installed model without the training files. Reproducing the run requires the private local `diffusion-chat/data` files, `scale-data/raw` PG-19 training shards with their hash manifest, and working directories for Recall 6.5 through 7.0. In particular, keep the original filtered pool and full-precision master checkpoint from 7.0. The project continues its own weights. Some of the local chat data contain distilled responses. Raw data and optimiser states are excluded from the distribution.

We used Python 3.11.6, NumPy 2.4.3, tokenizers 0.22.2, PyArrow 22.0.0, PyTorch 2.11.0+cu128 and Node 24.19.0 on Windows. An RTX 5090 trained the writer. A second GPU scored selected checkpoints without touching training. Exact results can depend on the hardware, libraries and floating-point kernels. Use an empty work directory for each run and stop at any error. All commands below run from the website root.

```powershell
$env:PYTHONUTF8='1'
$v='experiments/recall-six/v71'
$d='../recall71-reproduction'
node "$v/eval/protocol.mjs" "$d/eval"
python -B -u "$v/books.py" ../scale-data "$d/books"
python -B -u "$v/guard.py" .. "$d"
python -B -u "$v/collect71.py" .. "$d"
python -B -u "$v/dedup.py" .. "$d" tail
python -B -u "$v/dedup.py" .. "$d" books
python -B -u "$v/sustain.py" .. "$d"
python -B -u "$v/curriculum.py" .. "$d"
python -B -u "$v/train71.py" --base ../recall70-work/train/learned --data "$d/data" --out "$d/train/learned" --device cuda:0 *> "$d/learned.log"
python -B "$v/audit-tokens.py" "$d"
python -B "$v/reuse.py" .. "$d"
```

See [the training notes](TRAINING.md) for the curriculum, token definitions, overlap analysis and limitations. `--resume` restarts the trainer from the last completed checkpoint if the recipe is unchanged. Retain the training log through that checkpoint and append new lines to it.

For the optional nine-point learning curve run `python -B -u "$v/trajectory.py" "$d" cuda:1` in a second terminal with the same variables after the first logged update and before step 612. The monitor copies the selected model from a rolling checkpoint, so it must be running during training. Then `python -B -u "$v/writer-probe.py" "$d" cuda:1` scores the diagnostic title pairs from the saved exports. You can also append `--watch` to the latter command to score as training progresses.

To stage a rebuild, use `python -B "$v/install.py" "$d/train/learned"` in a disposable copy of the overlay where `v71/writer.json` and `v71/recall.bin` are absent. This checks the recipe, source and decoder hashes, total token and update counts and final writer file. Installation refuses to overwrite an existing export. Rebuild the site afterwards.

## Run the tests

The [reader study](READER.md) explains the gate training examples and its limits. For the main benchmark, follow [the conversation protocol](BENCHMARK.md) and save final results under `$d/eval/release`. For the extra studies, use [the memory checks](AUXILIARY.md), [paired advice study](tips/METHOD.md) and [informal wording challenge](wild/METHOD.md). The separate language comparison scores the same 2,022 reference examples using the six packed writers from 6.6 to 7.1. It checks old losses against the 7.0 archive.

```powershell
node "$v/train-gate.mjs" "$d/reader"
node "$v/reader-test.mjs"
python -B "$v/../v66/scale-check.py" "$d/train/learned" "$d/parity"
python -B "$v/language71.py" --device cuda:0 --data "$d/data" --prev ../recall65-work --prior ../recall70-work --held ../diffusion-chat/data/conv_eval.jsonl --writer "$d/train/learned" --out "$d/language"
python -B "$v/language-audit.py" --data "$d/data" --prev ../recall65-work --prior ../recall66-work --last ../recall67-work --previous ../recall68-work --recent ../recall69-work --released ../recall70-work --held ../diffusion-chat/data/conv_eval.jsonl --out "$d/language"
```

You can run the overlap scan in advance by adding `--scan-only "$d/mask.json"` to the last command. After scoring, rerun with `--use-scan "$d/mask.json"` in its place. The program checks training file hashes and each evaluation request and answer.

The training row hash is `2fb236af1cfc500f7525d1a0430cb6e2499fa95b1631779ee60bedc8259369c8`. `writer.json` records the packed writer and ZIPP decoder SHA-256 digests. The distribution's checksum manifest covers the exact SoftN file.

## Reproduce the app checks

The original benchmark keeps its initial results. Follow the privacy replay section in [the protocol](BENCHMARK.md) before regenerating the conversation viewer. That replay writes the final app’s recordings to `eval/privacy`. The six original comparison options remain in the viewer alongside the fixed app.

For the extra 36 chats, run the frozen study in [the informal test guide](wild/METHOD.md), then use these commands with the same output folder. The first tests the later correction check on the original drafts. The second decodes all 36 again with both the correction and privacy checks. All original token inputs matched on this set. The final score remained 18/36 with zero outdated answers marked verified.

```powershell
node "$v/wild/review.mjs" "$d/wild"
node "$v/wild/final.mjs" "$d/wild"
node "$v/review-test.mjs"
node "$v/privacy-test.mjs"
```

The [setback study](setback/METHOD.md) measures another writer cue on recorded histories. The [browser tests](PLAYER.md) cover both saved and fresh app instances. For the local release, we also ran the general website tests, the 6.3 through 7.0 integrations and a byte comparison against the 57 previous app archives. After the privacy change, we rebuilt the site, repeated the current app, catalogue, browser and site checks and compared all previous archives again.

## Inspect the evidence

The four HTML files can be regenerated from the evidence ZIP without training or inference. Extract it into an empty directory and set `$d` to its path. Keep the filenames together so that the conversation viewers link to each other.

```powershell
python -B "$v/transcripts.py" "$d" "$d/Recall-7.1.html"
python -B "$v/compare.py" "$d" "$d/Recall-7.1-pairs.html"
python -B "$v/progress.py" "$d" "$d/Training-7.1.html"
python -B "$v/reviewer.py" "$d" "$d/Review.html"
```

Give raters only `blind-review.zip`. They can open `Review.html` offline, save a separate JSONL file for each of three studies and load a partially completed file to resume. The separate evidence archive contains version keys. Automated metrics and examples do not establish human preference. `SHA256SUMS.txt` in the delivery covers the archives, viewers, app and reports.
