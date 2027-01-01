# Language NCA 1.0 browser lab

Open [Language NCA 1.0.html](Language%20NCA%201.0.html) in a browser, including offline. The file embeds the small exported decoder, the byte-level tokenizer, cell weights, fonts, licences and the interactive experiment. Inference runs locally on the CPU. It needs no Python environment, GPU, model server or training corpus.

## Repeat the same question after changing one fact

In the [opening example](preview.png), Mia reports that Lance trusts Alice and Alice lives in Perth. Ask “Where does the person Lance trusts live?” and compare the exact store and the cell grid.

1. Choose **Change city**. Check whether the second read follows the edit to Hobart. The first read should still return Alice.
2. Choose **Remove fact**. A store with no city report should acknowledge that it lacks the answer.
3. Choose **Restore** and **Add a conflicting report**. Jin now gives Sydney as Alice’s city. Look for a disagreement in the exact store and compare the cell grid.
4. Use **Edit names** to try unfamiliar names. Try a direct question, then choose **Reset question** to return to the two-step version. Enter submits a question, Tab moves between controls, Space activates buttons and the arrow keys move the grid timeline.

The model predicts actions from the two or three constrained input sentences and the question. This demo has a fixed name registry and a fixed set of relations and possible values. It can misread unfamiliar phrasing. In particular, avoid names that coincide with city, job or colour terms in the vocabulary. The browser does not learn new weights during a run.

## Read the evidence

**Evidence** shows the reports, decoded operations, query plan and actual reads. A guessed operation can use a wrong address. The exact store is a dictionary of the predicted records. It can preserve a bad prediction exactly. The cellular run instead reads the far cell after local updates. Both stop when a read returns an unknown or disputed value. A model draft is a short greedy continuation. A checked reply formats the result of the lookup with a template. Neither guarantees a correct fact.

Each intervention rebuilds a fresh episode from the selected reports. Removing a fact omits it from ingestion. It does not demonstrate selective erasure from an existing grid. The previous edit checksum stays in the interface for comparison. The inference engine accepts only the selected reports, tick count, registry names and question. Each new command starts a decoder with an empty attention cache.

**Save trace** downloads the current input, model identifier, frozen checkpoint digest, decoded actions, read paths, drafts, formatted answers and cell frames. The short FNV-1a value tracks source-specific decoded edits. It is a diagnostic checksum. It does not identify the neural state. The browser keeps no persistent database. Trace files can contain the names and question you enter.

## Inspect the grid and measurements

The [cell grid](grid.png) lets you change the number of synchronous ticks per command. The initial 4 × 4 grid is all zero. A single injection enters at the top left on the first tick of each command. The output lies six neighbour steps away. The replay includes every completed tick from writes through reads. Select a cell to see 32 channel values rounded to three decimal places. Each cell’s channels run left to right, top to bottom. Change the colour limit to inspect smaller activations. It only affects the rendering.

**Language** shows a constructed surface-text example with type-compatible substitutions. **Scaling** lists measurements bundled with the export. A pilot and a main run have different budgets. Compare like with like. Unmeasured sizes and metrics remain blank or pending.

## Build and check

After exporting the 1M model, run the following inside the experiment directory. Node.js builds the same standalone HTML through both entry points.

~~~sh
node viewer/build.mjs
python -B viewer/pack.py
python -B -X utf8 viewer/test_viewer.py --offline
~~~

From the repository root, install the dependencies and preview the local route.

~~~sh
npm ci
npm run build
npm start
~~~

Open [the local preview](http://127.0.0.1:4190/experiments/language-nca-one/) or use the Language NCA link on the homepage. The site build packages only the exported weights and viewer files. Its hosted route uses external scripts and styles to comply with the site’s content security policy.

In another terminal at the repository root, run the following. The same commands work in PowerShell with Python on PATH.

~~~sh
python -m pip install playwright
python -m playwright install chromium firefox webkit
npm run test:language-nca -- --browser chromium --regression
npm run test:language-nca -- --browser firefox
npm run test:language-nca -- --browser webkit
node tools/verify.mjs --site-only
npm test
~~~

Use `--base` for a different preview URL and `--executable` for a compatible browser binary. Without `--browser`, tests use installed Google Chrome. Tests exercise desktop and touch widths of 1366, 820, 375 and 320 pixels. They compare hosted answers to the same exported model offline, check the downloaded file byte for byte and verify that the interface displays the actual output even when that output is wrong. Windows WebKit loads the downloaded HTML in memory under offline conditions. The regression flag also opens all twelve previous Recall NCA pages at 390 pixels.

[Experiment overview](../README.md)
