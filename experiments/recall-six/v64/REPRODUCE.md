# Reproducing the local experiment

Start at the root of `f2i-com/neuralautomata.com` at `9891348b86dd8b05bfed245b33b111a105bec95d`. That was the actual starting commit and the requested base. The working directory had 28 unrelated status entries around Recall Conversation, its pages and verification. A separate detached checkout of the base isolated the baseline and final regression run. The final checkout adds just the files in `paths.txt` from the delivery. The overlay includes the selected weights. Earlier editions and their datasets stay in the base repository. No push, public deployment or training on personal chat logs was performed.

## Baseline before applying the overlay

Node 24.19.0 (minimum 22.12), npm 11.17.0, Python 3.11.6, PyTorch 2.11.0+cu128, NumPy 2.4.3 and tokenizers 0.22.2 were used on Windows. Browser tests used Chrome with Python Playwright 1.62.0 and psutil 7.2.1. CUDA work ran locally on two GeForce RTX 5090s. Use an initialized npm cache for offline installation. An ordinary `npm ci` in the base checkout populates it if necessary.

```powershell
npm ci --offline
npm run build
npm run test:recall-six-three
npm run eval:recall-six-three -- --smoke --device cpu --out checks/64/baseline
npm test
```

The isolated baseline passed. The CPU smoke ran about 148 s, 96/96 scheduled requests, 192 main and reverse scores, FP32 greedy decoding, seed 0, batch 64, bootstrap seed 62905. Maximum score difference on the runtime check was 0.0000064. This is an integration check. The full scores are measured separately. Original split SHA-256 `ff6fd85416bd157884a997415bda75233112020708993858d79b6adc21413132`. The evidence directory `baseline/v63` contains the request, decoder, source and response manifests. See [player digests](PLAYER.md) for the parent, tokenizer, decoder and delivered archive.

## Use the selected app

Apply the source ZIP in an independent checkout of the pinned revision, preserving the paths. The local project already has these files. Use LF line endings for Python and JavaScript files because study manifests verify raw bytes.

```powershell
npm ci --offline
npm run build
npm run test:recall-six-three
npm run test:recall-six-four
npm test
npm start -- 4204
```

Follow [the browser guide](PLAYER.md) for the four isolated offline sessions and failure simulation. The app bundle is `site/downloads/recall-six-four.softn`. Its writer SHA-256 is `5af0dc34db68bcbb06c407954d1127ab4e51c6177bc985bd03a99cba63cd9fe7`. The clean and working builds produced identical archive bytes. The commissioning checks included 16/16 correct weekday drafts and the eight required graph proofs. The unchanged older releases are checked against fixed package digests.

## Rebuild a model independently

Every run below needs a distinct, initially empty output directory. The short CPU study took 186.64 s here. It fits smaller datasets, runs selection, builds in isolation, runs smoke checks and writes its own archive and evaluation. It is excluded from quality tables. The full study uses the same interfaces. It also runs the project regression suite. Start from a Git worktree containing the base and overlay, with all original packed weights present. Choose a short output path on Windows.

```powershell
npm run reproduce:recall-six-four -- --smoke --device cpu --out checks/64/smoke
npm run reproduce:recall-six-four -- --full --device cuda:0 --out checks/64/full
```

Use `--device cpu` for slower FP32 training. A different machine or precision can yield different weights. Add `--resume` with the same settings to continue an interrupted study. Completed studies refuse reuse. Trained exports, scores and generated data stay out of the active site. Run the browser suite separately on the chosen build. The full evidence in this delivery came from running stages individually to use both local GPUs.

```powershell
npm run train:recall-six-four -- --device cuda:0 --seed 641733 --parser-seed 6401 --out checks/64/training
npm run select:recall-six-four -- --device cuda:0 --seed 641733 --input checks/64/training --out checks/64/selected
npm run eval:recall-six-four -- --full --device cuda:1 --train checks/64/training --writer checks/64/selected --out checks/64/evaluation
```

The standalone evaluation uses the installed reader. For a different reader use the isolated reproduction command, which installs both exports in its own candidate directory. Single-stage training and selection save full data and source hashes, vocabulary, labels, token references, optimiser, random states, generator position and checkpoints as appropriate. Keep the output folders together for resume. The selected app needs no checkpoints, Python or network.

## Commands for the recorded training and extra checks

The commands below use the recorded output names. To repeat, set `$d` to another empty sibling. The two training seeds change the fictional worlds as well as optimisation. Only the primary seed was used for selection. The secondary run only compares the full updates. See [the reader study](parser/README.md) for the reader replay and [the evaluation](eval/README.md) for scoring, decoding and component ablations. The evidence contains `eval/README.md` with the exact initial and post-fix command sequence and cache rules.

```powershell
$env:PYTHONUTF8 = '1'
$v = 'experiments/recall-six/v64'
$d = '../recall64-work'
python -B "$v/parser/train.py" --device cuda:1 --seed 6401 --out "$d/parser"
node "$v/parser/test.mjs" "$d/parser"
foreach ($arm in 'new','mixed') {
  python -B -u "$v/adapt.py" --arm $arm --device cuda:0 --out "$d/train/$arm"
}
python -B "$v/choose.py" --device cuda:0 --input "$d/train" --out "$d/chosen"
node "$v/weekdays.mjs" --baseline
node "$v/development.mjs"
npm run eval:recall-six-four -- --full --device cuda:1 --train "$d/train" --out "$d/eval/safety"
foreach ($arm in 'new','mixed') {
  python -B -u "$v/adapt.py" --arm $arm --device cuda:0 --seed 642101 --out "$d/train-seed2/$arm"
}
node "$v/sensitivity.mjs" "$d/eval/safety" "$d/train" "$d/train-seed2" "$d/eval/seeds" cuda:0
python -B "$v/control.py" --out "$d/control"
python -B "$v/adapt.py" --arm new --smoke --device cpu --out "$d/restart" --pause 2
python -B "$v/adapt.py" --arm new --smoke --device cpu --out "$d/restart" --resume
```

The resumed CPU run matched the stored next-batch digest and the uninterrupted packed export `826e38b519803fb8d9c4543fb39bb745e2082ea730610c92113fc2f56d902852`. Primary writer training took about three minutes per arm including setup in concurrent jobs and packed selection about 43 seconds. Both full training arms, the selected writer, the frozen control and 6.2 ran. No hardware-limited arm is pending. The control script creates a separate labelled archive using the full 6.3 writer and new reader. It checks the control identity, package writer and reader hashes and empty permissions. Use a fresh profile to compare apps. The four-session browser measurements belong to the selected package. Blinded human scoring remains open.

## Rollback

The public site and 6.3 download are unchanged. To switch in the local preview, open [Recall 6.3](http://127.0.0.1:4204/softn/#recall-six-three). To remove the overlay from a disposable checkout, close its preview and return to a clean checkout of the pinned revision. In a shared checkout, first back up any newer edits. Compare each current file with `changes.json` from delivery. Restore only unchanged modified files from `base-files.zip`. Move unchanged files marked added into a backup outside the repository. Leave every other path intact, including newer edits to listed files. Run `npm run build` and `npm run test:recall-six-three`. Clearing an app workspace is a separate choice and does not delete exported snapshots.
