# Reproduce Language NCA 2.2

Use Python 3.11.6 and Node 24.19.0. The portable verification of saved results requires no network, GPU or training data. It uses Python and Node. Browser checks require Playwright 1.62.0 and its installed binaries. The test machine ran Windows x64. Training used torch 2.11.0+cu128. See [requirements](requirements.txt) for package versions. All commands here run from the 2.2 experiment directory.

## Check the shipped files

```sh
python -B -X utf8 verify.py --test
python -B -X utf8 verify.py --browser
```

The first command validates the byte manifest, app builds, stored traces and reviewer forms, recomputes the paired generated results and runs the worker and presentation tests. The second opens the interactive study in Chromium, Firefox and WebKit and follows the link to Preview. To exercise the apps and time 100 warm requests use the following commands. Repeat with firefox or webkit in place of chromium.

```sh
python -B -X utf8 viewer/test_viewer.py --entry packed --browser chromium
python -B -X utf8 viewer/test_viewer.py --entry packed --browser chromium --mini
python -B -X utf8 viewer/test_viewer.py --entry packed --browser chromium --mini --html "Language NCA 2.2 Preview.html"
python -B -X utf8 viewer/test_viewer.py --entry source --browser chromium --no-bench
```

## Rebuild the study and local HTML

```sh
python -B -X utf8 pack.py
python -B -X utf8 preview.py
python -B -X utf8 report.py
python -B -X utf8 bundle.py --browser
```

The build assembles the two frozen single-file apps and writes an isolated Preview source under runs/preview. It reproduces the local study from measured JSON and compressed traces. The ZIP contains this directory except for checkpoints, caches, runs and the ZIP itself. The bundle command rechecks a fresh extraction before reporting a hash. No deployment runs.

## Refit the small models

Work on a separate copy for retraining. Keep the archived weights, manifests and panels with the original results. The two classifiers use separate runs in the same script. CPU is supported when CUDA is absent. Numerical differences may change hashes. The original frozen results and checksums only describe the archived release.

```sh
python -B -X utf8 fit.py
python -B -X utf8 pack.py
python -B -X utf8 preview.py
```

The earlier order and motion GRUs are unchanged. Their original training scripts are in the sibling language-nca-2.1 directory. The original backbone, vocabulary, training worlds and frozen scripts come from the [2.0 source](https://github.com/f2i-com/neuralautomata.com/tree/40add834a984d1c251759ce1a7664c4d14f0d811/experiments/language-nca-2.0). The app never needs the large training checkpoints.

## Replay the research in the full checkout

Use the original sibling 2.0 and 2.1 directories and matching run data for these commands. The earlier experiments provide baselines, the shared evaluation code, original INT8, FP32 and INT4 exports and the generated test set. [Capacity and provenance](CAPACITY.md) describes rebuilding the training sweep. Input and runtime digests protect the original measurements. A rerun of the frozen checks uses the original model weights.

```sh
python -B -X utf8 blind/verify.py
python -B -X utf8 xdb.py
python -B -X utf8 sweep22.py archive
python -B -X utf8 sweep22.py replay --resume
node roles.cjs
node evaluate.cjs
python -B -X utf8 preview.py
node extension.cjs
node generated.cjs --run --jobs 4
node generated.cjs --verify
python -B -X utf8 review.py --build
python -B -X utf8 review.py --verify
python -B -X utf8 passages.py
python -B -X utf8 report.py
```

Use the following optional command for the four INT8 source-worker costs. It reuses the original 2.0 seed 11 exports. The hardware and current system load affect timings. Test files and deployed assets are separate. Keep fresh measurement files separate from the archived run.

```sh
python -B -X utf8 viewer/test_viewer.py --entry source --browser chromium --sizes 5m 10m 25m 50m --out runs/sizes-browser.json
```

The balanced independent panels are now exposed. Preserve them for regression checks and reserve new stories for future experiments. [Reviewer instructions](review/README.md) describe how to compare paired human feedback if collected.
