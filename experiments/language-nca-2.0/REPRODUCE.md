# Running the conversational reading study

The simplest entry point is the single file [Language NCA 2.0.html](viewer/Language%20NCA%202.0.html). Open it in a modern desktop browser with WebAssembly SIMD. No Python, local server or account is needed for that file. The editable source viewer uses a worker and local resources, so serve its directory over loopback for development.

## Verify existing work

Commands below run from `experiments/language-nca-2.0`. Use Node 24.19.0, Python 3.11.6 and the pinned packages in `requirements.txt`. The measured build used Windows x64 and PyTorch 2.11.0+cu128. Install the corresponding PyTorch wheel for the device, then the pinned packages. Browser verification needs the three Playwright engines installed locally. The viewer itself never downloads an engine or a checkpoint.

```
python -m pip install -r requirements.txt
python -m playwright install chromium firefox webkit
python -B -X utf8 -m reading.verify --saved --browser --offline
python -B -X utf8 -m reading.report --manifest results/manifest.json
node viewer/independent-check.cjs
node fixture.cjs
```

The archived report uses the portable JSON in `results/`. The script verifies the source and recorded model hashes, stored desktop measurements, selected offline package, study, review safeguards and the independent worker replay. Browser verification repeats acceptance checks in temporary files. The browser tests on Windows block WebKit networking with a closed local proxy since its offline switch blocks local file URLs. All three engines assert zero web requests for the standalone build. Small-screen viewports test layout only.

## Rebuild the research runs

Use a fresh working copy for regeneration. The saved artefacts in this directory describe one frozen run. Hash mismatches deliberately halt a resume. Training requires the generated data, while portable verification does not. Historical comparisons need the sibling Language NCA 1.21 experiment and its earlier dependencies from the repository. The results ZIP already includes those measurements.

```
python -B -X utf8 -m reading.manual
python -B -X utf8 -m reading.prepare --config configs/study.yaml --audit
python -B -X utf8 -m reading.cache
python -B -X utf8 -m reading.verify --smoke --device cpu
python -B -X utf8 -m reading.train --size 10m --seed 11 --pilot --resume
python -B -X utf8 -m reading.sweep --freeze
python -B -X utf8 -m reading.sweep --sizes 5m 10m 25m 50m --seeds 11 23 47 --resume
python -B -X utf8 -m reading.sweep --control --sizes 10m --seeds 11 --resume
python -B -X utf8 -m reading.export --all-sizes --precision fp32 int8 int4
python -B -X utf8 -m reading.evaluate --all-sizes --all-readers --split dev --resume
python -B -X utf8 -m reading.legacy --split dev
node viewer/audit.cjs --split dev
python -B -X utf8 -m reading.grid_audit --split dev --size 5m --seed 11
python -B -X utf8 -m reading.select
```

The pilot and main jobs use different directories. Resume uses the source hashes, dataset, schedule, seed and sampler signature. For the original two-GPU run the disjoint job lists were `5m-11 50m-11 25m-23 10m-47 50m-47` and `10m-11 25m-11 5m-23 10m-23 50m-23 5m-47 25m-47`. Use `--jobs` and `--device cuda:0` or `--device cuda:1` for this split. A single CUDA device can run the entire sweep serially. Numerical results may vary across devices. Training uses a fixed 1,536-step recipe. Avoid changing that recipe inside an existing run directory.

The original selection is 5M, seed 11 for deployment. The following commands reproduce that comparison. The separately authored panel is already public in this package. A future independent evaluation needs new stories.

```
python -B -X utf8 -m reading.evaluate --all-sizes --all-readers --split test --resume
python -B -X utf8 -m reading.secondary
python -B -X utf8 -m reading.probes
python -B -X utf8 -m reading.legacy --split test
node viewer/audit.cjs --split test
python -B -X utf8 -m reading.grid_audit --split test --size 5m --seed 11
python -B -X utf8 -m reading.pack 5m int8
python -B -X utf8 -m reading.parity
python -B -X utf8 -m reading.deployment
node viewer/independent-check.cjs
node viewer/rescore.cjs
python -B -X utf8 viewer/test_viewer.py --browser chromium --entry both --capture viewer/preview.png
python -B -X utf8 viewer/test_viewer.py --browser firefox
python -B -X utf8 viewer/test_viewer.py --browser webkit
python -B -X utf8 viewer/test_viewer.py --sizes 5m 10m 25m 50m
python -B -X utf8 -m reading.summarize
python -B -X utf8 -m reading.report --manifest runs/manifest.json
python -B -X utf8 -m reading.bundle --traces
python -B -X utf8 -m reading.verify --saved --browser --offline
```

The locked evaluator keeps the initial action-based scores. Run `node viewer/rescore.cjs` before summarising to apply the stricter post-lock checks. The original worker and independent trace are preserved for comparison. The current worker applies the display safeguard. The historical selection stores the original worker hash in its safety checks. The independent audit checks the original weights, so use the archived 5M model if a different training device changes its bytes. The bundle generator writes checksums and the portable report, and can export a separate evaluation archive. The larger full-precision, optimiser and development-best checkpoints stay under `runs/`.

## Optional runtime rebuild

The checked-in WebAssembly kernel was built with Zig 0.14.1. The bundled, licensed XDB adapter uses SoftN 0.0.71 and esbuild 0.28.2 from the existing checkout. Point SOFTN_SDK to a local copy of that SDK if the default relative path is unavailable.

```
zig cc -target wasm32-freestanding -O3 -msimd128 -nostdlib -Wl,--no-entry -Wl,--export=mat -Wl,--export=norm -Wl,--export=add -Wl,--export=relu -Wl,--export=attend -Wl,--export=__heap_base -o viewer/kernels.wasm viewer/kernels.c
node xdb/build.cjs --check
```

The 1.23 release was checked in a disposable copy at 565ca9b. The root commands `node tools/build.mjs` and `node tools/verify.mjs` passed with 131 pages and 5,846 local links. Both `python -B -X utf8 verify.py --saved` and `--audit` passed from the sibling 1.23 directory. Language NCA 2.0 has no production route.

## Review and trace records

Two reviewers can open separate files under `review/`, read the rubric and export ratings. Each file has 500 anonymous replies from 100 common plans. The coordinator key stays outside the public bundle. After collecting both ratings locally, the coordinator can run `python -m reading.blind --out review --ratings first.json second.json`. No reviews were simulated.

The trace archive uses paths relative to the experiment. Each gzip JSONL row is an array of world ID, passage index, reader, turns and admitted graph IDs. Each saved turn starts with action, subject, relation, value, evidence IDs, original pass flag and reason. Graph turns append raw text, validated text, template, quote, fallback reason, predicted relation, score, predicted action, reference class, first failure and clarification candidates. Grid rows append graph candidate IDs, selected IDs and rounded scores. Correction lists identify changed turn IDs and first error type. World records carry scores and panel labels. See `viewer/bench.cjs` and `viewer/rescore.cjs` for the executable schema.
