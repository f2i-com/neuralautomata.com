# Running Recall NCA 1.4

The [offline lab](viewer/Recall%20NCA%201.4.html) works without a server or Python. For the study code, run commands from this directory using Python 3.11 and PyTorch. The recorded runs used PyTorch 2.11.0+cu128 on NVIDIA GeForce RTX 5090 GPUs. CPU inference works with the included checkpoints. Node.js is needed only for the engine comparison. The browser tests also require Playwright and the corresponding browsers.

## Use the live model

~~~python
from stream import Memory

m = Memory()
m.report('A', 'Will', 'trusts', 'Maya')
m.report('A', 'Will', 'helps', 'Luca')
m.report('B', 'Will', 'trusts', 'Bill')
print(m.answer('Will', 'trusts'))  # Conflict
for _ in range(512):
    m.aside('Maybe', 'Will', 'trusts', 'Tess')
m.retract('B', 'Will', 'trusts')
print(m.answer('Will', 'trusts'))  # Maya
print(m.answer('Will', 'helps'))   # Luca
~~~

`ask` returns all 22 probabilities. Both `ask` and `answer` send a real question, take six more steps and retain the resulting state. Use `wait(ticks)` for silence, `reset()` for a new session. The default is main seed 1. Choose another file with `Memory(checkpoint='runs/soft/seed-3.pt')`.

The grammar accepts the 16 names in [model.py](model.py). Subject IDs are 0–15. Relationship 0 is likes with values red, blue, green and gold (16–19). Relationships 1–3 are trusts, helps and follows with a name as the object. Self-reference is allowed. The eight acts in order are A says, B says, A retracts, B retracts, Maybe, Asks, Jokes and Chat. Retractions and questions use object ID 20 to signal no value. Outputs 20 and 21 are Unknown and Conflict. A separate act ID 8 pads short training sequences with silence.

## Verify the supplied checkpoints

~~~sh
python -B -m unittest -v test_grid
python -B audit.py --check-design
python -B audit.py
python -B audit.py --extra answer
python -B audit.py --extra free
python -B verify_browser.py
~~~

The audit computes labels by walking backwards from each question to each source’s last action. It independently regenerates the training streams, checks the held-out split for every real turn, and verifies each training hash and turn count. SHA-256 covers the padded input bytes in row-major order followed by the answer bytes. Add `--write` to regenerate the corresponding CSV and JSON files. The 4,108 intact decisions per seed contain 4,068 unique sequences. Some panels overlap and several statistics describe subsets of the same answers.

[verify_browser.py](verify_browser.py) compares 114 cases in normal, disconnected and erased modes, including empty and 96-turn histories. Across 3,453 ticks the largest absolute difference was below 0.0000005 for the 16 key norms, 16 scaled memory norms and 22 probabilities. All final decisions matched. The browser uses double precision. PyTorch runs in float32. Model scores are softmax outputs and have not been calibrated.

## Longer conversations and ablations

~~~sh
python -B challenge.py
python -B dialogue.py
python -B leakage.py
python -B summarize.py
~~~

These commands overwrite the corresponding result CSVs. The first three accept `--device cpu`, an alternative `--runs` tree or an alternative CSV path with `--out`. The summarizer reads the standard paths. The evaluations run all 16 cells. The equivalent diagonal computation is only a regression test.

* [challenge.csv](challenge.csv) records each checkpoint and probe. Random seed 917024 generates distractors on 12 target histories for each of eight names absent from training. Each name has one target relationship, with two names per relationship. Shorter gaps are prefixes of the same 512 turns. The gap queries branch from a live state. Embedded questions stay in the stream. The separate live test retains all 128 scored query states.
* [dialogue.csv](dialogue.csv) records the 16 changing sessions from seeds 61900–61915 per model seed. A session is perfect only when all 256 answers are right. The four score columns represent successive 64-question rounds.
* [leakage.csv](leakage.csv) compares four inference conditions on the exact same trained smooth checkpoints. The interventions set selected columns of the last four gate rows to zero. They never modify a checkpoint on disk.
* [summary.csv](summary.csv) contains five-seed means by model and a count of perfect switching sessions out of 80. [budgets.csv](budgets.csv) has one line per training job. [gates.csv](gates.csv) contains four learned strengths per act, including unused write strengths for acts with a zero object vector.

## Train fresh models

Use fresh output directories to preserve the supplied checkpoints. Commands below retain the original seed schedule. On a one-GPU machine omit `--device cuda:1`. CPU training can use `--device cpu`. On CUDA the normal path uses a fused optimiser and a captured graph after five steps. `--eager` disables capture. Hardware, library versions and kernels can change weights and timings.

~~~sh
python -B train.py --out repeat_pilot --models free,softfree --steps 400 --seeds 1,2 --initial --aux 0
python -B train.py --out repeat_screen --models main,free --steps 600 --seeds 1,2,3 --aux 0
python -B train.py --out repeat_guided --models main,free --steps 600 --seeds 1,2,3 --aux 2
python -B train.py --out repeat --models main --steps 600
python -B train.py --out repeat --models free,person,isolated --steps 600
python -B train.py --out repeat --models answer --steps 600 --aux 0 --device cuda:1
python -B train.py --out repeat --models single,open,soft --steps 600 --device cuda:1
python -B challenge.py --runs repeat --out repeat_challenge.csv
python -B dialogue.py --runs repeat --out repeat_dialogue.csv
python -B leakage.py --runs repeat --out repeat_leakage.csv
~~~

The original pilot files named main and soft predate speaker tying. The loader recognises them by the absence of the expanded option and uses free and softfree respectively. The pilot and screen logs predate the auxiliary loss, so a missing aux field means zero. In the main comparison, `answer` uses the same architecture as `main`, with auxiliary weight zero. Other model names correspond to the rows in the [study](README.md).

### Data and training budget

Every training example has 1–12 real history turns and a final question, left padded to 13 ticks. Six quiet steps carry the question to the opposite corner. Subject and name-valued object IDs are restricted to 0–7. Subject–relationship pairs with relationship equal to subject modulo four are excluded from every real training turn. This leaves 24 training keys, eight held-out familiar combinations and 32 keys with unseen subjects. The codebook includes all names and objects from the outset.

Seeds 1–5 initialise the networks. Example generation uses Python Random with 34000 plus the seed. The development set uses 88001 for 1,024 examples per curriculum. The same generated data for a given seed is used by every final variant. A run uses batches of 32, AdamW with learning rate 0.012 and weight decay 0.001, and gradient norm clipping at 1. The supervised auxiliary target is the latest active object vector for each source at the final queried key, or zeros for no report.

~~~text
loss = answer cross-entropy
     + 2 × mean over batch and sources of the summed squared object-vector error
~~~

The auxiliary term is used only during training. All runs save the final checkpoint at a fixed step count. No checkpoint is selected by test accuracy.

| Stage | Jobs | Steps per job | Mean development accuracy |
| --- | ---: | ---: | --- |
| Initial ten histories, untied gates, final answers only | 4 | 400 | 89.2% clipped, 89.6% smooth |
| Twenty histories, final answers only | 6 | 600 | 65.8% tied, 66.0% untied |
| Twenty histories with evidence targets | 6 | 600 | 100% tied and untied |
| Final eight variants × five seeds | 40 | 600 | See [summary.csv](summary.csv) |

The two curricula have different development sets. Only the matched final comparison isolates the auxiliary loss. The three guided seeds were reused in the final stage and count once in the five-seed results.

All 56 jobs together used 1,049,600 example presentations and 8,744,888 non-padding turns including questions. The five main jobs account for 96,000 examples and 801,066 turns, with 19,200 examples per seed. These are four-field events, not word counts. Summed logged training time was 98.7 seconds across all jobs, excluding data preparation and evaluation. The five main jobs took 1.57–3.01 seconds each and peaked at 149.4 MiB of allocated GPU memory as reported by PyTorch. Timings are machine-specific.

## Rebuild the lab

~~~sh
python -B export.py
python -B viewer/pack.py
python -B verify_browser.py
python -X utf8 -B viewer/test_viewer.py
~~~

The exporter embeds the fixed keys, eight evaluated controller outputs and learned reader weights from main seed 1 into [the engine](viewer/engine.js). The packer embeds that engine, the interface, styles, local fonts and licences in [one HTML file](viewer/Recall%20NCA%201.4.html). See [the viewer guide](viewer/README.md) for additional browser targets and WebKit’s local navigation limitation.
