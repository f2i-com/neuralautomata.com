# Pulse Garden for SoftN

Open `pulse-garden.softn` in a SoftN v2 host, or open `index.html` directly in a browser. The app includes its script, CSS, icon, Geist font and font licence. It requests no permissions and uses no network resources. The SoftN host supplies the sandbox runtime.

## Try the experiment

Choose **Try 1 cell** or **Try 2 cells** to run a single pulse to step 36. These shortcuts pause the simulation, turn the sources off and replace any manual changes to the grid. For the full comparison, follow these steps.

1. Choose **Gates** and turn **Sources off**.
2. Set **First opening** to **1 cell**. The setting restarts the trial. Choose **Play** if the simulation is paused.
3. Watch the wave hit the first wall. It enters the slit, but the next cell sees just one firing neighbour. It needs two.
4. Choose **2 cells**. With no further input, the first column after the wall fires at step 28. The readout samples all of column 41 with coordinates starting at zero. Any manually injected pulse there also counts.

**Spirals** begins with three broken fronts after 48 preparation steps. Try disabling the sources to see which waves sustain themselves. **Blank** has no sources. Tap or drag on the grid to draw with the current tool, or tab to the grid and use W, A, S, D and Enter. **Step** pauses and advances once. **Reset** restores the selected pattern, keeping its opening and source settings.

## How it runs

The event pulses in Poly-NCA inspired this experiment. Pulse Garden uses a hand-written cellular automaton. There are no learned weights. Each update reads all eight neighbours on a 128 × 80 grid with open boundaries. Resting cells fire if at least two neighbours are firing. States 1 and 2 fire, states 3 through 16 recover, then the cell rests again. Walls block firing. Enabled sources inject a small pulse before the update at steps 0, 34, 68 and so on.

The archive uses the JavaScript kernel in `shared.mjs` inside SoftN's ZIPP sandbox. The separate website implementation runs the corresponding ZIPP graph in `zipp.mjs`. Both use the same presets. Step counts are independent of device speed.

## Build

Run these commands from this folder. The packer needs only the Python 3 standard library.

```sh
python pack.py
node measure.mjs --check
node test-zipp.mjs
```

Edit `shared.mjs`, `ui.js`, `index.html`, `pulse.css` and `assets/`. The packer produces `pulse.js` from the two scripts so the browser can load the app from disk. It also writes the root-level SoftN manifest, empty permission list and app files into a ZIP archive named `pulse-garden.softn` with fixed entry timestamps. The two Node commands check the measurements and the website implementation respectively.

## Test in a host

The browser test needs Python Playwright, a local Chrome installation and a built copy of the SoftN runtime. This example uses the runtime directory from a SoftN checkout.

```sh
python verify.py /path/to/softn.com/packages/@softn/container/dist/runtime --screenshots checks
```

The optional final argument saves screenshots. The test opens the standalone file and mounts the real archive with `mountSoftNContainer` on a temporary loopback server. It checks desktop and touch layouts, rendering, drawing, erasing, playback, preset changes, keyboard input and the one-cell and two-cell trials. Tested with Chrome and `@softn/container` 0.0.70 using the lite engine.

For an existing web host, serve the full contents of `dist/runtime` under `/runtime/`, including its worker files and engines. Serve JavaScript modules as JavaScript and Wasm files as `application/wasm`. A minimal page can mount the archive like this.

```html
<script type="module" src="/runtime/softn.js"></script>
<softn-app style="display:block;width:100%;height:100vh"
  src="/pulse-garden.softn" runtime-url="/runtime/"></softn-app>
```
