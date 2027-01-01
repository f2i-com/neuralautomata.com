# Reproducing Recall NCA 1.0

Run the commands below from the experiment folder. The offline HTML and built SoftN app need no build toolchain. All weights are local. Never run the archived trainer in its original directory since its own filenames are fixed. The supplied reproduction wrapper always writes to a new directory.

## Environment used

* Windows, Python 3.11.6, NumPy 2.4.3 and PyTorch 2.11.0+cu128. The pilot was also rerun under NumPy 2.3.5. The CPU fallback is suitable for checking small configurations. Training used CUDA device 0 on a workstation with two RTX 5090 GPUs.
* Node 24.19.0 for the memory modules and inference verification. Browser tests used Python Playwright 1.62.0 and installed Chrome. esbuild 0.28.2 is needed only to repack the UI. The build scripts use an installed local esbuild or the sibling site's installed copy read-only. If necessary run `npm install --prefix web`.
* All measured inputs are synthetic. The new grids train from scratch, with the language stages continuing from this experiment’s own checkpoints. They require no service credentials, external language model or personal chat data.

## Verify the supplied artefacts

```powershell
python -B pilot/audit.py --retrained pilot/retrained --early pilot/early
python -B -m unittest -v test_recall
node controls/test.mjs
node controls/benchmark.mjs
node verify.mjs
python -X utf8 -B web/test_lab.py
```

The [original pilot guide](pilot/README.md) explains independent training and crossed seed tests. The Python unit suite checks combinatorial splits, query labels, cell neighbourhoods, gradients, causal continuation, interventions, locality and CPU replay of every supplied PyTorch checkpoint. It verifies final classification counts and the current-stage language losses. The JavaScript tests compare all 240 pilot prompts on four exported models with PyTorch, including internal states on selected probing sequences. The Chrome test serves only the viewer on an ephemeral loopback port, exercises the actual SoftN archive at desktop and touch widths and opens the standalone HTML with networking disabled.

## Start small

```powershell
python -B train.py --out check-small --models dual --updates 30 --seeds 1 --device cpu
python -B train.py --out first-repeat --models dual,multi,single --seeds 1 --updates 300
```

An output tag creates a new folder under `runs/`. An existing tag fails before training. Choose a different suffix for each repeat. The trainer stores CPU float32 state dictionaries and a JSON record per model and seed. JSON records contain the configuration, sampling arguments, selected minibatch losses, timing, memory and test metrics. These are evaluation and transfer checkpoints. They do not include the AdamW moments required for an exact optimiser resume.

## Matched and diagnostic runs

Use the commands independently. Each 1,200-update single-task trial sees 76,800 examples drawn with replacement. The default device is CUDA 0 if available. The default seeds are 1, 2 and 3. Use `--eager` to disable graph capture.

```powershell
python -B train.py --out matched-repeat --updates 1200
python -B train.py --out deeper-repeat --updates 1200 --models transformer2
python -B train.py --out interrupted-repeat --models dual --updates 1200 --robust
python -B train.py --out unrested-repeat --models dual --updates 1200 --robust --no-rest
python -B train.py --out independent-repeat --models dual --updates 1200 --independent
python -B train.py --out corner-repeat --models dual --updates 1200 --corner --blanks 7
python -B memory_study.py --out memory-repeat.json --repeats 10
```

The memory study deliberately reads the supplied `matched`, `interrupted`, `unrested` and `independent` families. Each mask is shared by both questions and by all three seeds. Select a new output filename. Exact bitwise agreement on another CUDA or BLAS build is not guaranteed.

For a dual-GPU workstation, `shard.py` assigns independent seeds round robin. This preserves per-run batch size and requires no gradient synchronisation. The launcher was checked in dry-run mode. Concurrent training on the two physical cards was not tested. Omit `--dry-run` when both cards are free to run the displayed jobs.

```powershell
python -B shard.py --devices cuda:0,cuda:1 --seeds 1,2,3,4 --models dual,multi,single --updates 300 --out two-cards --dry-run
```

The one-seed screens use `--models dual --seeds 1 --updates 300`. Each row supplies the additional flags for an independent run.

| Saved folder | Additional switches |
| --- | --- |
| moore | `--neighbours 8` |
| wide | `--neighbours 24` |
| coarse | `--size 8 --coarse` |
| four | `--rules 4` |
| eight | `--rules 8` |
| steps | `--propagate 2` |
| local_first | `--corner --blanks 7` |
| local_double | `--corner --propagate 2 --blanks 4` |
| local_three | use `--models multi --corner --blanks 7` |

`--size` accepts 4, 8, 16 or 32. `--width` sets channels in both fields. `--rules` accepts 1, 3, 4 or 8. `--rate` sets the slow step scale between zero and one. The hierarchy uses a memory field half the fast field's side length. For larger field tests, start with a small batch. Configuration overrides change the parameter count, so use the defaults for matched comparisons.

## Progressive language training

```powershell
python -B train.py --out lessons-repeat --models dual --schedule one,identity,pilot,triple,correction,repeat,delay,hop,paths,pilot --updates 160 --robust
python -B language.py --source lessons-repeat --out words-repeat --updates 160
python -B language.py --source lessons-repeat --out replay-repeat --updates 160 --replay
python -B language.py --out words --device cpu --seeds 1 --prompt "Can we go to the park?"
```

The last command uses the included word checkpoint. For sampling, set `--temperature` above zero. Output is capped at 24 tokens. For an optional local extension to the authored chat examples, pass `--extra my-dialogue.jsonl` while training. Each line is an object such as `{"split":"train","prompt":"hello","reply":"hello there."}`. Provide a separate test split and avoid duplicates. The word tokenizer lowercases English words and handles basic punctuation. Replies must contain a token, and combined prompts and replies can contain at most 96 tokens including speaker tags. The built-in experiments used no external corpus.

## Rebuild derived files

These commands regenerate the summaries and viewer using the recorded runs. They do not train or replace any checkpoint. Keep the recorded folder names for this rebuild. The aggregate CSV files also include any additional runs in this experiment.

```powershell
python -B tasks.py
python -B summarise.py
python -B export.py
node verify.mjs
python -B web/pack.py
python -B offline.py
python -X utf8 -B web/test_lab.py
```

[benchmarks.csv](benchmarks.csv) uses fractions for accuracy and sample SD. In [language.csv](language.csv), each row identifies the checkpoint stage and the evaluation task. Seconds, positions and targets trained refer to the stage and repeat across its evaluation rows. There is no perplexity for programmed lookup. The [app guide](web/README.md) describes the local player, and the [study](STUDY.md) explains which comparisons are meaningful.
