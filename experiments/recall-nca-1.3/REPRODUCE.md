# Running Recall NCA 1.3

The [standalone HTML](viewer/Recall%20NCA%201.3.html) runs locally without a server, Python or network access. The model and evaluation code use Python 3.11 and PyTorch 2.11.0. The experiments used float32 with CUDA 12.8 on two RTX 5090 GPUs. Earlier project directories are unnecessary.

## One grid, many updates

From the 1.3 directory, run `python -B stream.py` or use the interface below. This is a closed vocabulary. Use the names and colours listed in [model.py](model.py). Ask only about a person already introduced. There is no unknown or absent response class.

~~~python
from stream import Memory
m = Memory()
m.tell("Will","red")
m.tell("Bill","blue")
m.tell("Maya","gold")
print(m.ask("Will"))
m.tell("Will","green")
m.wait(24)
for person in ["Will","Bill","Maya"]:
    print(person, m.ask(person))
~~~

The default is seed 1 of the reset-trained schedule. Give the constructor a checkpoint path to try different weights. `tell` encodes a single three-word statement and runs three ticks. There is no separate correction function. `ask` sends a name, the word “likes” and seven silent ticks to a temporary copy. The saved grid evolves for the same nine ticks in silence. For a snapshot with no elapsed time use `ask(person, advance=False)`. `reset` empties all cells. The object stores tensors between calls and retains no fact list. Edits update the state of this episode, without changing model weights.

The underlying PyTorch interface accepts B×L integer arrays and returns B×4 raw logits. Names use IDs 0–15. Red, blue, green and gold use 16–19. The verb is 20 and silence is 21. A sequence ends in the two-word question. Seven silent ticks are appended by default. The helper assumes the last two tokens form the question when applying interventions.

## Verify the included evidence

Run these commands from this directory. Evaluation uses the supplied tensor-only checkpoints and replaces the indicated measurement exports. Training is optional.

~~~powershell
python -B -m unittest -v test_grid
python -B audit.py --write
python -B audit.py --retention --write
python -B challenge.py
python -B dialogue.py
python -B dialogue.py --retention
python -B dialogue.py --extra rehearsal
python -B dialogue.py --extra clipped
python -B dialogue.py --extra sparse
python -B dialogue.py --extra extended
python -B followup.py
python -B export.py
python -B verify_browser.py
python -B viewer/pack.py
python -X utf8 -B viewer/test_viewer.py
~~~

* [audit.py](audit.py) independently reconstructs the 96,000 base training rows across five seeds for each principal schedule. It compares their SHA-256 fingerprints with the run logs, checks exclusions and scores held-out cases on CPU. The retention check uses the same source rows, before adding the silences and intervention. The two controlled test suites share examples. Keep their scores separate.
* [challenge.py](challenge.py) compares six conditions on the same generated histories. It processes a common prefix once, copies the resulting state for each possible question and checks selected paths against direct evaluation. Use `--device cpu` if needed. [challenge_seeds.csv](challenge_seeds.csv) holds raw counts. In [challenge.csv](challenge.csv), revised means the last two statements about the person differ. Others includes unchanged people and people whose latest statement repeated their previous colour. The `four_edits` key means four people with two corrections.
* [dialogue.py](dialogue.py) measures cumulative accuracy, interval accuracy, full-session success and final probe performance. Its **live** path keeps the updates triggered by each query and the **branch** path does not. Exact same wall-clock tick counts are used for both. [followup.py](followup.py) writes the extra training comparison, gate values at unit-amplitude inputs, and the budget for each job.
* [export.py](export.py) bundles the two seed-1 weight sets into [the JS engine](viewer/engine.js). [verify_browser.py](verify_browser.py) needs Node.js. It checks every cell magnitude and probability against PyTorch over 164 scenarios, including both training schedules and all interventions. All final choices matched over 11,700 frames with a peak absolute numerical difference below 0.000001. The last UI test needs Python Playwright and Chrome. It runs offline.
* [test_grid.py](test_grid.py) checks the holdouts, exact receptive field, erasure, a rotation of all identity vectors and 128 sequential API reads with 15 revisions.

## Re-run training

To preserve the included weights, use a fresh folder with copies of the Python scripts. For a full rebuild copy the viewer sources and `engine.template.js` too. Each training command refuses to overwrite an existing checkpoint. Remove `--device cuda:1` on a single-GPU machine. Use `--device cpu` to run without CUDA or `--eager` to disable graph capture.

~~~powershell
python -B train.py --models primary,additive --seeds 1 --out pilot --updates 240
python -B train.py
python -B train.py --models additive,isolated,mixed
python -B train.py --models bits --lr .008 --device cuda:1
python -B train.py --models retention --device cuda:1
python -B train.py --models rehearsal,clipped --out reading
python -B train.py --models sparse --device cuda:1 --out reading
python -B train.py --models sparse --out extended --updates 1200 --cost .06
~~~

The checkpoint paths are `<output>/<model>/seed-<number>.pt`. Each sibling JSON records the model class, arguments, exact base-stream fingerprint, loss samples, time, peak PyTorch allocation, nonblank word count and accuracy on a separate set of 512 development examples. The battery uses seeds 1–5. The initial pilot is separate. No early stopping or best-seed selection was used.

The default schedule has 600 minibatches of 32. AdamW uses step size 0.02 for 1.3 and 0.008 for the 1.2 reference, weight decay 0.001 and gradient clipping at norm 1. The first five updates count as warm-up before CUDA Graph replay. The base generator is Python Random seeded with 41000 plus the model seed. Names are sampled without replacement within each initial set, rejecting any containing both Will and Bill. There are one to four people, zero to two inserted revisits which must change colour, then a question sampled uniformly over those people. The pre-question gap is sampled from [0,0,1,2,4]. Silence on the left brings the sequence to 24 tokens without advancing the empty state. Only the last colour is supervised.

The retention schedule gives half of every batch six additional pre-question ticks and then removes fast state and messages. The other half gets six extra leading blanks. In repeated-question schedules each group of four rows receives zero, one, two or three extra copies of the final question with a silent tick following each copy. Unused positions are silent. The input stream digest always covers the original rows and answers before these changes.

“Clipped” uses the hard sigmoid, clamp((x+3)/6,0,1), in place of the logistic function for all three gates. “Sparse” adds 0.015 times the mean write and removal opening across all six word features to the final cross-entropy. “Extended” uses the sparse rule for 1,200 updates at cost 0.06. Earlier logs omitting the cost field use the original 0.015 value for sparse and no cost for the other models. The extended condition changes both the penalty and the budget.

Across 52 jobs, including exploratory runs, there were 14,817,750 nonblank input words. This counts each input word once, excluding parallel cell computations, padding and silent ticks. Total training time summed over jobs was about 182 seconds. Some jobs overlapped on separate devices. Timings exclude evaluation and are not controlled speed comparisons. See [budgets.csv](budgets.csv) for measurements.
