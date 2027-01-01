# Recall NCA 1.0 viewer

[Preview](preview.png) · [SoftN engine-2 archive](recall-nca-1.0.softn)

Run this command from the `recall-nca-1.0` folder to open a local server that serves only the viewer.

```powershell
python -m http.server 4199 --bind 127.0.0.1 --directory web
```

- [Open the ZIPP viewer](http://127.0.0.1:4199/) to run the exported affine maps with the local WebAssembly kernels. The header reports the active backend. A JavaScript fallback handles browsers without the kernel.
- [Open the SoftN player](http://127.0.0.1:4199/player.html) to mount the actual `.softn` archive in the bundled SoftN Container 0.0.70 JavaScript lite runtime. The guest runs the same float32 weights using the portable JavaScript matrix product.
- A compatible SoftN engine-2 host can import the archive itself. Only the included browser host was tested. Both web entries use local HTTP for module loading. Stop the local server with Ctrl+C.

The guest requests no permissions. All model weights, input processing, fonts and results are local. Reloading clears any input and hidden states. The interactive comparison always uses the first seed. The benchmark tab shows several seeds separately from these live predictions.

## Three checks to try

1. Select **Replay**, then **Pause**. Use **Step** to advance one token. Select **Rule selection** and tap a cell for its current channels and gate weights. With a keyboard, focus a grid, then use Enter or the arrow keys.
2. Choose **Ask Bill** under **Examples**. Compare the three predictions with **Ask Will**. The models see exactly the words in the token strip. Unknown words all share one token. This viewer predicts a colour and does not generate free-form language.
3. Select the sixth word of the initial example. Select **Clear fast**, then **Damage**, then **Sleep**, and play the final two tokens. **Restore** replays through the current word without interventions. Repeat with **Interrupted** to change the dual-grid checkpoint. The other two models stay untouched.

Each 4 × 4 field contains 16 cells with 12 channels each. A cell's smaller tiles show the signed channels, ordered left to right and then down. The colour scale interpolates from its midpoint using the square root of the absolute value. All values share a fixed scale. The rule view gives the largest mixing weight its own colour and displays the complete distribution as a stacked bar. Erased cells are crossed out until the next update. Damage targets a deterministic sequence of cells, starting at index 3 and advancing by 5 modulo 16. The measured retention tests instead use a seeded mask shared by paired questions.

## Build and verification

The bundled viewer is ready to use. To rebuild it in a separate checkout, install the Python training dependencies, Node.js 22 or newer and esbuild 0.28.2. The packager also recognises the workspace's existing site toolchain. If esbuild is missing, run `npm install --prefix web` in this experiment. From the experiment folder run

```powershell
python -B export.py
node verify.mjs
python -B web/pack.py
python -B offline.py
python -X utf8 -B web/test_lab.py
```

The exporter uses the matched and interrupted logs and checkpoints plus the independent control measurements. The packager regenerates `measurements.mjs` from `runs/matched`, `runs/interrupted` and `runs/unrested`, then bundles the UI, weights, measurements, styles, fonts and licences with fixed ZIP timestamps. The browser regression test requires Python Playwright and an installed Chrome. It starts an ephemeral loopback server, checks desktop and touch layouts, tests the two backends against each other, exercises the playback and memory controls, and checks training and benchmark views. It leaves all training files unchanged.

The SoftN runtime comes from the local site distribution with its [licence](softn/LICENSE.txt) and [notice](softn/NOTICE.txt). ZIPP includes its [licence](zipp/LICENSE) and [notice](zipp/NOTICE). The Neural Automata mark, Geist and Plex are from the same local website, with licences under `assets`.
