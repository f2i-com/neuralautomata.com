# Running Recall 6.6

## Use the trained model

The source archive is a complete **overlay** for a fresh checkout of `neuralautomata.com` at `9891348b86dd8b05bfed245b33b111a105bec95d`. It includes the local Recall 6.4 and 6.5 dependencies. Extract at the repository root. Use an isolated checkout to keep unrelated work intact. Preserve LF line endings on the training scripts. The hashes are byte-sensitive.

```powershell
npm ci
npm run build
npm run test:recall-six-six
npm run test:recall-six-five
npm run test:recall-six-four
npm run test:recall-six-three
npm test
npm start -- 4206
```

Open [the player](http://127.0.0.1:4206/softn/#recall-six-six). An alternative is to import `site/downloads/recall-six-six.softn` in the local SoftN player. See [the player tests](PLAYER.md) for the browser setup. The packaged decoder and weights are ready for use. Only the training checks and research scripts need Python and Torch.

The local delivery folder includes SHA-256 checksums, an evidence archive, a separate blind review packet and a list of changed paths. To undo only this round in a disposable checkout, restore the files in `pre-6.6.zip` and remove the paths with a null previous hash in `changes.json` **only if** their current hash still matches the supplied 6.6 hash. Rebuild the site. No other path needs to change.

## Repeat training locally

The following needs the original local data and checkpoints. There are no downloads in the scripts. The source bundle excludes raw corpora, user messages, optimizer state and intermediate training weights. See [6.5 reproduction](../v65/REPRODUCE.md) for the parent run. Required inputs include the full-precision large writer, 6.5 train and development splits, guarded evaluation files and the hashed 6.5 held chat list. The initial writer SHA-256 is `f13826c406ac662b47ce9be4aa4d98908aba33d788b62d2b758ad769800c840b`.

The original setting used Windows, Node 24.19, Python 3.11.6, NumPy, tokenizers, Torch 2.11 with CUDA 12.8 and two RTX 5090s. Each arm fits on one of these cards. The two arms can also run in sequence on one device. Model digests can differ across hardware and software versions. Run from the site root with a new output directory.

```powershell
$v = 'experiments/recall-six/v66'
$d = '../recall66-reproduction'
$p = '../recall65-work'
$c = '../diffusion-chat/data'
node "$v/eval/protocol.mjs" "$d/eval"
python -B "$v/corpus.py" --root $c --prev $p --reserved "$d/eval/reserved.jsonl" --out "$d/data"
foreach ($arm in 'learned','static') {
    $device = if ($arm -eq 'learned') { 'cuda:0' } else { 'cuda:1' }
    python -B "$v/train66.py" --data "$d/data" --base "$p/train/large" --out "$d/train/$arm" --arm $arm --device $device
    python -B "$v/train66.py" --data "$d/data" --base "$p/train/large" --out "$d/train/$arm-repeat" --arm $arm --device $device --seed 660714
}
```

The primary seed was 660713. Compare the training JSONL SHA-256 with `617207f6017842f5b4c835a80b4bb1e78c66d6f63903d4f4b4ed58a57bf0a798`. The reserve was frozen before training. Inspect `data/data.json` for source and split hashes. The trainer checks the parent, data, and generator before optimization. Use `--resume` for a matching incomplete run with `state.pt`. The trainer checks the stored recipe and the next batch hash. A smoke run uses separate output paths and `--smoke` for the data or `--steps` for training. The installer refuses smoke weights.

## Evaluate the final updates

```powershell
python -B "$v/language66.py" --device cuda:0 --data "$d/data" --prev $p --held "$c/conv_eval.jsonl" --static "$d/train/static" --writer "$d/train/learned" --out "$d/language"
python -B "$v/language-audit.py" --data "$d/data" --prev $p --held "$c/conv_eval.jsonl" --out "$d/language"
python -B "$v/language66.py" --device cuda:0 --data "$d/data" --prev $p --held "$c/conv_eval.jsonl" --static "$d/train/static-repeat" --writer "$d/train/learned-repeat" --out "$d/language-repeat"
node "$v/benchmark.mjs" --full --device cuda:1 --writer "$d/train/learned" --static "$d/train/static" --out "$d/eval/release"
node "$v/eval/audit.mjs" "$d/eval/release" "$p/eval"
python -B "$v/eval/check_data.py" "$d/data" "$d/eval/release"
node "$v/repeat.mjs" "$d/eval/release/legacy" "$d/train" "$d/repeat-first" cuda:1 --first
node "$v/repeat.mjs" "$d/eval/release/legacy" "$d/train" "$d/repeat" cuda:1
python -B "$v/compare.py" "$d/eval/release/legacy" "$d/Recall-6.6.html"
```

The repeat comparison decodes the same 1,000 Combined inputs again with each pair of writers. The optional standalone HTML viewer is pinned to the recorded first-seed totals. It includes invented benchmark messages, generated replies and the evidence supplied to the writer. All displayed records come from the main study. It runs offline, with one link to open the separate local demo.

See [scoring and post-study replay](BENCHMARK.md) and [CPU and WebAssembly parity](KERNEL.md). Compare the writer digest before replaying an archive against a new run. To package a newly trained writer, work in a **fresh overlay** with `recall.wasm` in place and move the packaged `v66/recall.bin` and `v66/writer.json` aside first. The installer refuses to overwrite them.

```powershell
python -B "$v/install.py" "$d/train/learned"
npm run build
npm run test:recall-six-six
node "$v/eval/parity.mjs" "$d/eval/release"
```

A different trained model can legitimately fail the pinned behavioural regressions. Inspect any differences before sharing a new model.
