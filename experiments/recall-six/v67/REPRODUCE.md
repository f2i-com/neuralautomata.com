# Reproducing Recall 6.7

## Start the existing app

The source ZIP is a complete overlay for the website at `9891348b86dd8b05bfed245b33b111a105bec95d`. Extract it into a clean checkout at that revision, preserving the LF line endings. It includes the earlier local editions, the trained 6.7 writer and the shared 6.6 WebAssembly decoder. The app runs locally with no model service.

```powershell
npm ci
npm run build
npm run test:recall-six-seven
npm run test:recall-six-six
npm test
npm start -- 4208
```

Open the [local player](http://127.0.0.1:4208/softn/#recall-six-seven). See [player tests](PLAYER.md) for the browser checks and [benchmark notes](BENCHMARK.md) for the full study. The app is also available as an importable file in `site/downloads`.

## Rebuild the training runs

Use the same training machine for exact hash checks. This study used Python 3.11.6, PyTorch 2.11.0+cu128, NumPy, tokenizers, Node 24.19 and two RTX 5090s under Windows. Preserve the original [6.6 workspace and checkpoints](../v66/REPRODUCE.md), the [6.5 parent](../v65/REPRODUCE.md) and local data. They are required to repeat training and excluded from the public-facing bundle. The 6.6 training recipes and cache files are checked against the original experiments. Run these commands from the website root in PowerShell with a fresh output directory.

```powershell
$d = '../recall67-reproduction'
$v = 'experiments/recall-six/v67'
$b = '../recall66-work'
$a = '../recall65-work'
$c = '../diffusion-chat/data'
node "$v/eval/protocol.mjs" "$d/eval"
node "$v/graph-challenge.mjs" "$d/evidence"
python -B "$v/conversation.py" --root $c --prev $a --prior $b --new $d --out "$d/data"
python -B "$v/recover.py" --prior "$b/train/learned" --out "$d/exact"
python -B "$v/adapt67.py" --base "$d/exact" --data "$d/data" --device cuda:0 --out "$d/train/learned"
```

The restoration uses CUDA for the exact packing check. It takes the norms, embedding, projection scales and ternary digits from the original 6.6 file. Within a digit's quantization bin it retains a latent value from the step 2,400 checkpoint if that value produces the correct digit. Otherwise it uses the digit times the scale. It verifies every byte of the export before accepting the trainable state. Multiple latent states can map to the same file. This recovers equivalent inference weights without claiming recovery of the exact hidden training state. The optimizer starts fresh. Use `--resume` with the same arguments to continue an interrupted 6.7 run from the saved step. The installer refuses a smoke run or an existing installed model.

## Separate quantization effects

The factorial experiment reuses the frozen fixed-grid control and combined intervention from 6.6. It trains the two missing conditions on that same corpus. Keeping the additional conversations out of all four arms makes the scale and ramp comparisons interpretable.

```powershell
foreach ($arm in 'scale','ramp') {
    $device = if ($arm -eq 'scale') { 'cuda:0' } else { 'cuda:1' }
    python -B "$v/factor.py" --reference "$b/train/learned" --base "$a/train/large" --data "$b/data" --arm $arm --device $device --out "$d/train/$arm"
}
node "$v/factorial.mjs" "$b/eval/release/legacy" "$b/train" "$d/train" "$d/factorial" cuda:1
python -B "$v/language67.py" --device cuda:0 --data "$d/data" --prev $a --prior $b --held "$c/conv_eval.jsonl" --train "$d/train" --writer "$d/train/learned" --out "$d/language"
python -B "$v/../v66/scale-check.py" "$d/train/learned" "$d/parity"
```

To use a fresh model, first make a separate copy of the overlay without the preinstalled `v67/writer.json` and `v67/recall.bin`. Run `python -B "$v/install.py" "$d/train/learned"` there before building. Repeat [the graph study](EVIDENCE.md), the [chat study](BENCHMARK.md) and the [player checks](PLAYER.md). Generate the offline conversation viewer with `python -B "$v/compare.py" "$d/eval/release" "$d/Recall-6.7.html"`.

For rollback in a disposable checkout, `pre-6.7.zip` contains the previous versions of modified files. Remove new files listed in `changes.json` with a null previous digest only if they still match the delivered digest. Restore the previous files and rebuild. The 6.6 download remains available independently.
