# Reproducing the corner study

Run from the 1.1 folder. The standalone [HTML](viewer/Recall%20NCA%201.1.html) works offline without installing anything. The training and checks use Python 3.11 and PyTorch 2.11.0. Training here used float32 on CUDA 12.8, GPU 0 of an RTX 5090 workstation. The original 1.0 diagnostic and trace exporter expect a sibling folder named `recall-nca-1.0` with its original source and saved checkpoints. That project is also available on [GitHub](https://github.com/f2i-com/neuralautomata.com/tree/f2ddcfe3eb57a703cafaa6b6dd915db10ef18c62/experiments/recall-nca-1.0). The 1.1 trainer, unit tests and audit have no 1.0 dependency.

## Check the included results

~~~powershell
python -B -m unittest -v test_corner
python -B audit.py
python -B diagnosis/probe.py
python -B export_traces.py
python -B viewer/pack.py
python -X utf8 -B viewer/test_viewer.py
~~~

The CPU audit reloads all 133 supplied 1.1 checkpoints, compares held-out counts and paired counts to the saved training records, tests barriers, measures initial and trained gradients, and performs slow-state interventions. It regenerates the two CSV files and `interventions.json`. Floating-point trajectories may differ across library versions and devices. The final browser check needs Python Playwright and Chrome. It runs with networking disabled.

## Ask the model a different question

This example uses the actual one-rule dual checkpoint. Input indices are derived only from words. The supported language is two three-word facts followed by a two-word question. Replace the last name to compare the two answers.

~~~powershell
@'
import torch
from corner import WORDS, COLOURS
from trial import load_model, reset_fast
x = torch.tensor([[WORDS.index(w) for w in "maya likes blue noor likes green maya likes".split()]])
m, _ = load_model("matched","dual1",1)
memory, _ = load_model("gradual_reset","dual1",1)
with torch.no_grad():
    print(dict(zip(COLOURS,m(x).softmax(-1)[0].tolist())))
    print(dict(zip(COLOURS,memory(x,gap=6,interrupt=reset_fast).softmax(-1)[0].tolist())))
'@ | python -B -
~~~

## Re-run training

All output tags must be new. The names here have an `again_` prefix to protect the originals. The default device is CUDA 0 when available. Use `--device cpu` for a small smoke test or `--eager` for uncaptured CUDA updates. The study used CUDA Graphs after five ordinary updates, all counted in the budget. Training uses final answer cross-entropy, AdamW with learning rate 0.008, weight decay 0.001 and gradient norm clipping at 1. The model seed is s and the CPU sampling stream is seeded with 2000 + s. Every trial uses batches of 64 drawn with replacement. Full trials have 1,200 updates. The 300-update screen served as a preliminary check.

~~~powershell
python -B trial.py --out again_smoke --seeds 1 --updates 300
python -B trial.py --out again_matched
python -B trial.py --out again_confirm --seeds 4,5,6,7,8,9,10
python -B trial.py --out again_directional --models dual --transport none
python -B trial.py --out again_fixed --models dual --transport fixed
python -B trial.py --out again_wire --models dual --transport fixed --relay-only
python -B trial.py --out again_newpairs --split names
python -B trial.py --out again_delay --gap 6
python -B trial.py --out again_interruption --models dual1,dual --gap 6 --interrupt
python -B trial.py --out again_gradual --gap 6 --ramp
python -B trial.py --out again_gradual_reset --models dual1,dual --gap 6 --ramp --interrupt
python -B trial.py --out again_retention_confirm --models dual1,dual --gap 6 --ramp --interrupt --seeds 4,5,6,7,8,9,10
python -B trial.py --out again_spatial --split-sources
python -B trial.py --out again_spatial_names --split-sources --split names --models dual1,dual
~~~

The default variants are single, multi, dual1 and dual. They respectively mean one field with one rule, one field with three rules, two fields with one rule each, and two fields with three rules each. The default seeds are 1–3. The main comparison combines matched and confirm. The memory comparison combines gradual_reset and retention_confirm. All other conditions use seeds 1–3 except smoke. The time, peak PyTorch allocation, loss samples, configuration and detailed counts live in the JSON file alongside each float32 state dictionary. These are inference weights, without optimiser state.

Across all 133 short jobs there were 79,872,000 input tokens, excluding silent ticks. No trial saw more than 614,400 input tokens. Summed training time was about 431 seconds, including CUDA Graph capture and excluding evaluation and packaging. Peak PyTorch allocation was under 45 MiB per trial. These timings include shared workstation effects. The jobs were run sequentially on one GPU.

## Reading the exports

* [seeds.csv](seeds.csv) has one row per checkpoint. [summary.csv](summary.csv) contains arithmetic means by condition, with sample standard deviation for the main accuracy column. Scores and seed SD are fractions. Rows with different gaps, splits or input sites answer different questions.
* `barrier` removes messages across the middle vertical boundary for all ticks. `cut` blocks all links. `no_signal` blocks only incoming signal channels. `only_signal` blocks neighbouring fast and slow states. In the residual model the transmitted signal can still depend on local processing state. The separately trained `wire` control omits that correction as well.
* `short` uses four post-query blank ticks, so the query cannot reach the reader. `gapN` inserts N blank ticks before the query. `clearN` additionally erases all fast and signal channels at the end of that gap. The main `accuracy` column uses the training condition's final gap, with an intact state.
* [interventions.json](interventions.json) contains four matched-seed comparisons, gradients per input occurrence, and slow-state tests. The exact sign-flip calculation uses all 1,024 sign patterns. It is descriptive. The held-out seed pairs share a training sample order and one split, and decisions on these tests informed follow-up experiments.
* [diagnosis/findings.json](diagnosis/findings.json) contains diagnostics for the three frozen 1.0 corner and three broadcast controls. The readout probes are offline fits only. The 1.1 model never sees their outputs.
* The [replay](viewer/README.md) visualises recorded examples. The exporter checks the causal boundary and the final logits against PyTorch before writing `viewer/traces.js`.
