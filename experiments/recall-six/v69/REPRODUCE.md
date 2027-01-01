# Running and reproducing Recall 6.9

## Start with the packaged app

Import `recall-six-nine.softn` into the SoftN player, or use [the local site](http://127.0.0.1:4210/softn/#recall-six-nine). The archive includes the model and ZIPP decoder. A browser with WebAssembly SIMD support is required. The offline experiment viewer is a separate HTML file.

For a fresh site build, extract `Recall-6.9-source.zip` over a clean website checkout at `9891348b86dd8b05bfed245b33b111a105bec95d`, preserving paths and LF endings. The overlay includes the previous local editions from 6.4 onward. Use PowerShell from the site root.

```powershell
npm ci
npm run build
npm run test:recall-six-nine
npm run test:recall-six-eight
npm start -- 4210
```

See [the player guide](PLAYER.md) for import, layout, memory, cancellation and browser checks. The receipt in `SHA256SUMS.txt` covers the download and delivery files. The final app SHA-256 is `553c46aeca4d599b0d616a809424c6ae25e91ba481a630c55773a999d64cf2db`.

## Recreate the training run

The weights are already installed. Training from local inputs requires the project's original diffusion-chat data directory and the 6.5 through 6.8 working directories. The previous final 6.8 full-precision state is required. Neither the corpus nor the checkpoint is distributed here. Training was run on Windows with Python 3.11.6, PyTorch 2.11.0+cu128, an RTX 5090, NumPy, tokenizers and Node 24.19. The main benchmark used a second RTX 5090. For exact comparisons match these versions. The command sequence uses a fresh output directory.

```powershell
$env:PYTHONUTF8 = '1'
$v = 'experiments/recall-six/v69'
$d = '../recall69-reproduction'
$c = '../diffusion-chat/data'
$b = '../recall68-work'
node "$v/eval/protocol.mjs" "$d/eval"
node "$v/span-challenge.mjs" "$d/spans"
python -B "$v/collect.py" --root "$c" --out "$d/pool"
python -B "$v/collect.py" --root "$c" --out "$d/pool" --prose
python -B "$v/recover.py" --prior "$b/train/learned" --out "$d/exact"
python -B "$v/curriculum.py" --root "$c" --prev .. --new "$d" --out "$d/data"
python -B "$v/policy.py" "$d/data" "$d/policy"
python -B "$v/adapt69.py" --base "$b/train/learned" --verified "$d/exact" --data "$d/data" --device cuda:0 --out "$d/train/learned"
python -B "$v/../v66/scale-check.py" "$d/train/learned" "$d/parity"
python -B "$v/language69.py" --device cuda:0 --data "$d/data" --prev ../recall65-work --prior "$b" --held "$c/conv_eval.jsonl" --writer "$d/train/learned" --out "$d/language"
python -B "$v/language-audit.py" --data "$d/data" --prev ../recall65-work --prior ../recall66-work --last ../recall67-work --previous "$b" --held "$c/conv_eval.jsonl" --out "$d/language"
```

The collection script reads the training partitions and the existing conversation shard, discards truncated answers, applies the earlier corpus filters plus additional content and quality checks, keeps at most one example per normalised question and caps repeated answers. The prose sampler draws one passage per selected document within this round. Sampling from the same source may repeat material from an earlier round. Eligibility, use in training and novelty are separate measures. The evidence includes the source hashes and counts in `pool/sources.json`, the final split report in `data/data.json` and the recipe in `train/learned/recipe.json`.

A verified reconstruction of 6.8 from its continuous weights must reproduce the earlier packed model. The 6.9 run used seed 69173, fresh AdamW state, hard ternary linear weights with a trainable scale per group of 128, FP32 master weights, BF16 autocast and peak weight and scale rates of 0.000005 and 0.00035. Old knowledge batches use 85% distillation from an earlier Recall writer at temperature 2 and 15% label loss. Other batches use label loss. No external pretrained weights were loaded. We kept step 1,948 as planned. The training loop took 331.8 seconds with peak GPU allocation of 12,155 MiB. The final full-precision state was retained locally.

The action model extracts English word and adjacent word-pair features, including sentence boundaries. It uses 24 tanh hidden units, dropout during training and eight output scores. The policy file stores coefficients rounded to five decimal places. Training used seed 6951, 14 epochs and 6,624 distinct question strings. The 946 held-out strings shared generation patterns with training. All 946 predictions agreed between PyTorch and JavaScript, with maximum probability difference below 0.000004. The more informative tests use independently authored prompts in the main study.

For an independent model installation, use a disposable overlay without the two 6.9 files `writer.json` and `recall.bin`. Run `python -B "$v/install.py" "$d/train/learned"` there. Compare the regenerated `$d/policy/policy.mjs` with the one in the overlay and use the matching trained policy. Rebuild. The installer checks the source digests and will not overwrite a model.

| Asset | SHA-256 |
|---|---|
| Parent | `0ed117b195b91195ed745607bab56d1ef7483a6cdc8b9458e60a16b542814537` |
| Training rows | `28b409ccd7e4823d27565bc72af9862e95343bd3de83e73c7a899f9e58548028` |
| Writer | `875f350b0ed4647d6620e440476f229f3b4693bb6d04b19e567de39cd3f34b86` |
| Shared ZIPP decoder | `0318610ec9220d995face16ab7de18bd3c8fdb4d33d91399fc2f8cf5e8858097` |

## Rerun studies

Use [the benchmark protocol](BENCHMARK.md) with outputs in `$d/eval/release`, and [the copying protocol](SPANS.md) with outputs in `$d/copy` and `$d/spans`. The study reader is `chat.mjs`. The final player wraps it in `review.mjs`. Keep replay records in `$d/eval/review`. The following checks use the installed weights.

```powershell
node "$v/policy-test.mjs" "$d/policy"
node "$v/topic-inputs.mjs" "$d/topics"
node "$v/topic-bench.mjs" "$d/topics" "$v" cuda:0
node "$v/walkthrough.mjs" "$d/walkthrough"
node "$v/review-test.mjs" "$d"
python -B "$v/compare.py" "$d" "$d/Recall-6.9.html"
```

The viewer can also be recreated without a GPU by extracting the evidence archive into a fresh folder, using that folder as `$d` and running just the final command. For blind comparisons give raters only `blind-review.zip`. Version keys and scores are in the separate evidence archive.

To roll back a disposable site overlay, restore the previous versions of changed files from `pre-6.9.zip`. Remove only the new paths with a null previous digest in `changes.json` whose current hashes match the delivery, then rebuild. The 6.8 app remains available independently.
