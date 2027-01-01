# Reproduce Recall 6.5 locally

The checkout starts at `f2i-com/neuralautomata.com` revision `9891348b86dd8b05bfed245b33b111a105bec95d` with the local Recall 6.4 overlay. The full source ZIP includes both overlays. Apply it to a separate checkout of that commit. The active workspace already contains the files. The isolated verification checkout excluded the unrelated Recall Conversation edits already present. No earlier edition was retrained or overwritten.

Use Node 22.12 or newer, npm, Python 3.11, PyTorch, NumPy and tokenizers. The recorded environment used Node 24.19.0, npm 11.17.0, Python 3.11.6, PyTorch 2.11.0+cu128, NumPy 2.4.3 and tokenizers 0.22.2 on Windows with two GeForce RTX 5090 GPUs. Training used BF16 autocast with FP32 master parameters. Benchmark decoding used FP32 with TF32 disabled. For browser checks install Playwright, Chrome and psutil. Preserve LF in the training sources because hashes cover the actual bytes.

## Use the trained downloads

```powershell
npm ci --offline
npm run build
npm run test:recall-six-five
npm run test:recall-six-four
npm run test:recall-six-three
npm test
npm start -- 4205
```

Run `npm ci` without the offline flag if the local package cache is empty. The [player guide](PLAYER.md) describes real browser tests. These additional commands run the three desktop trials sequentially and verify the generation against Node. Use a fresh output path. The preview remains local.

```powershell
python -B -u experiments/recall-six/v65/timing.py --port 4205 --out checks/65/timing
```

Chrome 159.0.8154.113, one browser job at a time, 1366 px, Windows with an AMD Ryzen 9 9950X3D. The larger site test suite ran in the background. These are descriptive measurements on nine editable prompts per edition with one cold start each. All 27 replies matched the independent Node run. See `player/timed/sequential.json`. Durations are in ms. Throughput includes prefill. The different writers can produce different reply lengths.

| Edition | Cold | First token, median | Turn, median / p95 | Median reply tokens/s |
|---|---:|---:|---:|---:|
| Compact | 1179 | 633 | 778 / 1201 | 13.40 |
| Q4 | 1522 | 1482 | 2007 / 2941 | 5.09 |
| Ternary | 1693 | 1511 | 2053 / 3003 | 4.95 |

## Refit the writers

The data generator needs the local `diffusion-chat/data` directory and the previous local 6.4 evidence folder containing `safety`. The previous evaluation supplies only exclusions for deduplication. Do not put raw datasets, private workspaces or checkpoints in the web root. The 6.5 evidence ZIP includes the pretraining exclusion list of new benchmark prompts as `eval/reserved.jsonl`. The commands below reuse this project's paths, replacing `$d` with a new folder for each study. The actual run used `../recall65-work`. If there is only one GPU, set each device to `cuda:0` and run in order.

```powershell
$env:PYTHONUTF8='1'
$v='experiments/recall-six/v65'
$d='../recall65-repeat'
$t="$d/train"
python -B "$v/data65.py" --root ../diffusion-chat/data --legacy ../recall64-work/eval/safety --reserved ../recall65-work/eval/reserved.jsonl --out "$d/data"
npm run train:recall-six-five -- --data "$d/data" --device cuda:1 --arm distilled --out "$t/distilled"
npm run train:recall-six-five -- --data "$d/data" --device cuda:0 --arm plain --out "$t/plain"
npm run train:recall-six-five -- --data "$d/data" --device cuda:0 --arm large --out "$t/large"
npm run train:recall-six-five -- --data "$d/data" --device cuda:0 --arm qat --start "$t/large" --out "$t/qat"
python -B "$v/matched.py" --data "$d/data" --start "$t/large" --device cuda:1 --out "$t/second"
python -B "$v/language.py" --data "$d/data" --train "$t" --held ../diffusion-chat/data/conv_eval.jsonl --device cuda:1 --out "$d/language"
```

The large stage also creates `q4` and `ptq` next to `large`. The second-pass training controls start from that same float checkpoint. In the main trainer add `--resume` with the same arguments to resume a saved progress checkpoint. The additional exposure control is one separate run. All primary endpoints use the last fixed update. No choice among checkpoints used final outcomes. Measured results are for one seed. The evidence contains the exact data hashes, recipes, progress logs and decoded rows. It omits the training dialogues and optimiser snapshots.

### Model and optimiser

The 6.3 width of 640 grows to 1,280. The original ten attention heads become twenty with the same rotary angles. Hidden units in the feed-forward layers are replicated with multiplicity compensation. Each duplicated input pair uses complementary gains centred near 0.75 and 0.25. Three inserted blocks start with zero output projections and behave as identities. On a development probe the initial maximum absolute logit drift was 0.0000101. The trained writer has 14 independent blocks with a 4,096-wide feed-forward hidden layer.

The first pass uses 788 updates at batch size up to 112. Data and optimisation seed 650271. Peak learning rate is 0.0000125 for Compact and 0.000006 for the larger model. On reasoning batches the distilled variants use 15% answer cross-entropy plus 85% teacher KL divergence at temperature two, scaled by temperature squared. Other batches use answer-only cross-entropy. The plain compact control uses cross-entropy throughout. All use AdamW, gradient clipping at one, 4.5% warmup and cosine decay.

For the ternary study we combine the two correlated halves of each input matrix, then split the rounded coefficient into coarse and residual balanced digits, using separate scales in a three-to-one ratio. Scales are fitted in blocks of 128. One control packs immediately. In the ternary training pass the forward path rounds every linear weight to its fixed scaled grid on every update. A straight-through gradient updates the latent weights. The embedding remains trainable in floating point and is quantized to int8 for export. A matched control repeats the same data order, batch schedule, optimiser reset and 0.000035 peak rate using ordinary projections and packs afterwards. It uses the same amount of training data and the same number of steps. Actual elapsed time differs. See [the kernel specification](KERNEL.md) for decoding and the exact Rust build.

### Install an explicit candidate

The delivered exports are already installed. Use an independent staging checkout for new models. Move the three current `recall.bin` and `writer.json` pairs into a backup outside that checkout first. Keep the WASM files and the tokenizer. `install.py` validates each source and refuses to overwrite another candidate.

```powershell
python -B "$v/install.py" "$t/distilled" compact
python -B "$v/install.py" "$t/q4" large
python -B "$v/install.py" "$t/qat" ternary
npm run build
npm run test:recall-six-five
```

Follow the [benchmark commands](eval/README.md) with the same training root. For the equal-exposure comparison, use the following once the primary run exists. The writer key `ptq` within the continued folder refers to the second-pass control.

```powershell
$e="$d/eval"
npm run eval:recall-six-five -- --full --device cuda:1 --batch 48 --reference "$e/release" --ptq "$t/second" --out "$e/continued"
node "$v/eval/compare.mjs" "$e/continued" ptq "$e/qat" qat "$e/matched-qat.json"
```

The measured continued run reused only its own precomputed token outputs with identical request IDs, weights and decoder config. The equivalent fresh command above generates them in the same step. The archived primary `guarded` run is the final reader replay. All 34,284 rows agreed with the original run except parser timing.

## Rollback

Use the existing 6.4 or 6.3 route immediately. To restore the local pre-6.5 checkout, back up newer edits and inspect `changes.json`. For files matching their delivered SHA-256, restore modified paths from `pre-6.5.zip` and move added paths to a backup directory outside the repository. Leave unlisted paths and any file changed after delivery intact. Then rebuild and run the 6.4 tests. Previous app storage is separate. No rollback on the public host is necessary.
