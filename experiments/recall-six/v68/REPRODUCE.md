# Reproducing Recall 6.8

## Run the trained app

Use a clean website checkout at `9891348b86dd8b05bfed245b33b111a105bec95d`. Extract `Recall-6.8-source.zip` over that checkout with paths and LF line endings intact. It includes all the required local changes from 6.4 through 6.8, including the earlier models. This is an overlay for that revision. To run just the app, import `recall-six-eight.softn` into the SoftN player. The standalone comparison page `Recall-6.8.html` runs without installing the site.

```powershell
npm ci
npm run build
npm run test:recall-six-eight
npm run test:recall-six-seven
npm test
npm start -- 4209
```

Open the [local player](http://127.0.0.1:4209/softn/#recall-six-eight). See [browser tests](PLAYER.md) and [benchmark commands](BENCHMARK.md). Use a desktop browser with WebAssembly SIMD support. Model inference runs locally. File size and working memory differ. The decoder used 100,335,616 bytes of WASM memory in the parity check, before other app and browser overhead.

## Training prerequisites

The run used Windows, Python 3.11.6, PyTorch 2.11.0+cu128, NumPy, tokenizers, Node 24.19 and an RTX 5090. The benchmark ran on a second 5090. Use the same software, hardware and local data for hash checks. Preserve the original 6.5, 6.6 and 6.7 work directories, especially the 6.7 step-400 checkpoint, training, development and historical evidence files. These and the local conversation data are required for repeating the training and language evaluation. They are excluded from the delivery. See the previous instructions in `experiments/recall-six/v67/REPRODUCE.md`.

Start at the website root and choose a fresh output directory. Freeze the test prompts before generating training examples.

```powershell
$env:PYTHONUTF8 = '1'
$d = '../recall68-reproduction'
$v = 'experiments/recall-six/v68'
$a = '../recall65-work'
$b = '../recall66-work'
$c = '../recall67-work'
$held = '../diffusion-chat/data/conv_eval.jsonl'
node "$v/eval/protocol.mjs" "$d/eval"
node "$v/topic-challenge.mjs" "$d/topics"
python -B "$v/copy-cases.py" "$d/copy"
python -B "$v/recover.py" --prior "$c/train/learned" --out "$d/exact"
python -B "$v/curriculum.py" --prior "$c" --new "$d" --out "$d/data"
python -B "$v/adapt68.py" --base "$d/exact" --data "$d/data" --device cuda:0 --out "$d/train/learned"
python -B "$v/../v66/scale-check.py" "$d/train/learned" "$d/parity"
python -B "$v/language68.py" --device cuda:0 --data "$d/data" --prev "$a" --prior "$c" --held "$held" --writer "$d/train/learned" --out "$d/language"
python -B "$v/language-audit.py" --data "$d/data" --prev "$a" --prior "$b" --last "$c" --held "$held" --out "$d/language"
```

Recovery adjusts 864,677 ternary digits relative to the earlier checkpoint, retaining compatible within-bin information. Export before training must match the packed 6.7 parent byte for byte. The original full-precision final 6.7 weights cannot be uniquely inferred. Training used seed 68173, AdamW, hard ternary weights with learned scales per 128 elements, BF16 autocast and FP32 parameters. Base learning rates were 0.0000065 and 0.0005 for weights and scales respectively. For old-knowledge batches, a frozen earlier Recall writer supplied 85% distillation loss at temperature 2 alongside 15% target loss. Other batches used target loss. The training loop took 149.2 seconds with a peak allocation of 11,639 MiB. The recipe and step log are included in the evidence.

For an independent installation, use a separate copy of the source overlay that omits only the two 6.8 files `recall.bin` and `writer.json`. Run `python -B "$v/install.py" "$d/train/learned"` there and rebuild. The installer checks the parent, export, recipe hashes and decoder. It refuses to replace existing weights. Training is unnecessary to use the supplied model.

## Verification

| Item | SHA-256 |
|---|---|
| Packed 6.7 parent | `0835edce6fbb1dec743660e3883ba4dd47239b9cfdce5b1e4aa017e914f89dcd` |
| 6.8 training file | `a75f2e8d10795cbdd861a70c8ae4510c02c37127379cc5f6a812e03beb06c881` |
| 6.8 writer | `0ed117b195b91195ed745607bab56d1ef7483a6cdc8b9458e60a16b542814537` |
| Shared decoder | `0318610ec9220d995face16ab7de18bd3c8fdb4d33d91399fc2f8cf5e8858097` |
| Reviewed SoftN archive | `d78266e2e95ad73c1f89040f17828ce7ca6355aa79cfd032fecfa77f488171b0` |

The packed decoder and reference agreed on all 256 greedy token choices across 1,048,576 logits. Maximum absolute logit difference was 0.00001336 rounded up. The main evaluation separately checked 21 generated responses against WASM. See [conversation and facts](BENCHMARK.md), [topic recall](TOPICS.md) and [copying](COPY.md) for the commands. Keep original and reviewed scores separate.

For the viewer either extract `Recall-6.8-evidence.zip` as `$d` in a fresh location or generate those three studies with outputs under `$d/eval/release`, `$d/topics` and `$d/copy` respectively. The conversation freeze file `$d/eval/reserved.jsonl` is also required. Run `python -B "$v/compare.py" "$d" "$d/Recall-6.8.html"`. For independent review share just `blind-review.zip`. The evidence contains both the scored outputs and the version keys.

The evidence includes a full site test of the original 6.7 checkout, the first 6.8 build and targeted integration tests for 6.3 through 6.8. The final build has separate HTML, link, 6.7, 6.8 and browser checks. For rollback in a disposable checkout, restore the old files from `pre-6.8.zip` and remove newly added files listed in `changes.json` with a null previous value only when they still match the delivered hash. Rebuild. The older SoftN apps also remain individually available.
