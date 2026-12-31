# Recall 6 · Can the writer use what it remembers?

[Current release](v62/README.md) · `com.neuralautomata.recall-six` · engine 2 · frozen Recall Chat writer on ZIPP

[Read the findings](REPORT.md) · [Try the correction](PLAYER.md) · [Reproduce the comparison](eval/README.md) · [Train the selector](selector/README.md) · [Built app](https://neuralautomata.com/downloads/recall-six.softn)

**Try this first.** Open [the player](https://neuralautomata.com/softn/#recall-six). Choose **Follow a friend**, **Review facts**, then **Approve selected**. Review and approve the proposed move from Perth to Hobart. Choose **New chat** and ask “Where does Mira’s friend live?” with **Compare all 4**. Read the generated sentences first. Expand **Inspect** to see which facts each run could actually use. The displayed answer can come from the evidence checker.

## Run locally

From the `neuralautomata.com` root on Node 22.12 or newer, with the checked-in Recall Chat assets and a WebAssembly SIMD-capable browser, run

```powershell
npm ci
npm run build
node tools/check-chat.mjs
npm start -- 4197
```

Use the port printed by the preview. The web player and file import run the same archive, with one copy each of the model and decoder. They have separate storage identities. The player needs no network after loading. For a portable copy open `site/downloads/recall-six.softn` with a compatible SoftN player. See [player notes](PLAYER.md) for browser checks, snapshot recovery, controls and measurements.

| Mode | Where the evidence comes from |
| --- | --- |
| A · Transformer, default | The writer reads recent text and the question. No fact store or graph. |
| B · Memory | One approved field for a visible, resolved person and field. Its value cannot become another lookup key. |
| C · Graph | A temporary index of claims and events in the visible conversation. No saved facts. |
| D · Combined | The same bounded plan with approved cells available for individual steps. |

The user reviews proposed writes against their original spans. The six durable fields are friend, city, job, instrument, pet and hobby. Current values live in the 256-cell grid with up to 64 keys. The grid learns placement. The writer's weights never change. Revisioned metadata describes approval and provenance. It cannot restore a missing value. Typed plans can follow up to four fields, continuing only through people. A changed dependency invalidates the result. Temporary events, focus, plans, intentions and disagreements use the visible conversation. New chat clears transient state. Forget removes a field. Clear workspace removes this app’s saved state. Exported snapshots must be managed separately.

## Test and reproduce

Open another shell at the site root. The first four checks below need only Node and the release files. Smoke runs generate fictional examples locally. Allow several minutes for CPU inference.

```powershell
npm run test:recall-six
node experiments/recall-six/eval/test.mjs
npm run eval:recall-six -- --smoke
node experiments/recall-six/eval/verify.mjs --smoke
npm test
```

For training and the accelerated evaluator use Python 3.11 with PyTorch 2.11.0, NumPy 2.4.3 and tokenizers 0.22.2. CPU builds suffice. For the browser checks use Chrome and Python Playwright. No private corpus, external model download or cloud service is required.

```powershell
python -B experiments/recall-six/selector/test_selector.py
npm run train:recall-six -- --smoke
npm run eval:recall-six -- --full
npm run train:recall-six -- --full
```

The two full commands default to CPU. To use the local CUDA setup for a new study, run

```powershell
python -B experiments/recall-six/batch.py --check --device cuda:0
npm run eval:recall-six -- --full --backend torch --device cuda:0 --out checks/recall-six/current
node experiments/recall-six/eval/verify.mjs --full --out checks/recall-six/current
node experiments/recall-six/sample.mjs checks/recall-six/current cuda:1
npm run train:recall-six -- --full --device cuda:1 --out checks/recall-six/selector-current
```

On one GPU substitute `cuda:0` for `cuda:1`. To resume, repeat the exact evaluation or training command in its original environment. Use a new output path when changing code, backend, batch settings or device. The frozen run (`eval/study/manifest.json`) predates the indirect-report fix. [Reconstruction instructions](eval/README.md#reproduce-or-audit-the-recorded-run-locally) preserve that distinction. Do not overwrite the recorded study or annotated review sheets.

## Implementation and changed paths

- `experiments/recall-six/` holds the entire new experiment. `app.mjs`, `index.html`, `chat.css`, `icon.svg`, `storage.mjs` and `NOTICE.txt` form the player. `core.mjs` handles the shared prompt, generation and checked display. `language.mjs`, `memory.mjs` and `resolve.mjs` handle interpretation, approved state and verification. `released.mjs` adapts only the JSON import and token trace from the released decoder. `native.mjs` and `batch.py` load the same packed bytes. `*-test.mjs`, `test.mjs` and `isolation.mjs` exercise boundaries and real generation. `eval/`, `sample.mjs` and `selector/` are research tools outside the package.
- `README.md`, `package.json`, `src/catalogue.mjs`, `src/lab-nav.mjs`, `src/softn.mjs`, `public/figures/recall-six.svg` and `public/player.js` register the local project, commands, navigation and storage identity. This was the 45th app in the catalogue. The 40 Pattern Lab experiments retain their routes.
- `tools/six.mjs`, `tools/trials.mjs`, `tools/six-check.py`, `tools/catalogue-check.py` and `tools/nav-check.py` package and test it. The missing lazy module `public/softn/runtime/worker-chunks/guest-indexeddb-D4JHEDTV.js` comes from the matching SoftN SDK. See [provenance](PLAYER.md#verification).

The 6.0 study used the earlier Recall Chat weights. The original measurements are preserved in [the run record](RUNS.md). References to `recall6-work` and `recall61-work` in these notes refer to the local study archives. Raw transcripts, checkpoints and review sheets are excluded from this distribution. Use fresh output directories for reruns.
