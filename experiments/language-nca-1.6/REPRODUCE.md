# Run Language NCA 1.6

Open [Language NCA 1.6.html](viewer/Language%20NCA%201.6.html) directly. The file contains the weights and all browser assets. The [lab guide](viewer/README.md) describes controls, packing and browser tests.

## Run the reader

From the experiment directory, use Python 3.11 with the [listed dependencies](requirements.txt). The study used Python 3.11.6, PyTorch 2.11.0 with CUDA 12.8 for training, NumPy 2.4.3, Tokenizers 0.22.2 and Node 24.19.0. Installation can require network access. Verification and chat work offline on CPU.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 verify.py
python -B -X utf8 chat.py --demo
python -B -X utf8 chat.py
~~~

Try these lines in chat.

~~~text
Mia: Orla lives in Perth.
Question number 2012. Where does Orla live?
As of 2012, where does Orla live?
Mia: Orla lives in Hobart.
Where does Orla live as of today?
~~~

The responses should give Perth, decline the past request without a read and then give Hobart. End a custom question with a question mark. The dialogue wrapper also accepts some direct commands. Use /reset to clear memory and /quit to exit. Choose up to 12 single-word names and four sources with --names and --sources.

## Check the study

The verifier checks the archive manifest if present, the 104 pinned inputs, the viewer build and the study summaries. It regenerates 5,400 prompts with their registries, compares both readers to the stored predictions, replays 216 current or numbered cases on both stores before and after edits, repeats digit and placement interventions, and runs the unit tests. It checks the recorded cross-language comparison. Rerun the main scorer with Node available to regenerate the JavaScript predictions.

Use a separate working copy to regenerate outputs. Keep Python assertions enabled. The scripts below write to results. The overlap audit reads the frozen training summaries. The interventions use the main scorer's output.

~~~sh
python -B -X utf8 -m eval.score
python -B -X utf8 -m eval.interventions
python -B -X utf8 -m eval.overlap
python -B -X utf8 -m eval.date_probe
python -B -X utf8 -m eval.audit
python -B -X utf8 -m eval.dialogue
python -B -X utf8 -m unittest discover -s tests
~~~

The [scores](results/scores.json) contain totals, bootstrap intervals and paired support outcomes. [Factual](results/fresh.json), [current](results/now.json), [numbered](results/numbered.json) and [historical](results/past.json) rows retain each plan, tag and vote. Other large groups use gzip-compressed JSON Lines. The [date](DATES.md) and [overlap](OVERLAP.md) reports describe their own tests.

## Train a separate replication

Start from a disposable copy. Training overwrites the selected weights, controls and fit summaries. The default fits all three seeds. Add --device cpu or --seeds 11 for a smaller run. The 1.5 parent checkpoints and frozen decoder are included.

~~~sh
python -B -X utf8 train16.py
python -B -X utf8 reader16.py
python -B -X utf8 viewer/pack.py
~~~

Numerical variation can change checkpoint hashes. Keep the original results and their manifest intact. In a separate replication folder, move the copied freeze.json and SHA256SUMS aside before creating a new manifest with `python -B -X utf8 freeze.py --initialize`. Rerun all evaluations there. Training or selecting on the published challenge requires a new independent test for any generalisation claim.

Run `python -B -X utf8 bundle.py` to create the deterministic study ZIP. It includes a file manifest and omits bytecode, training caches and earlier archives.
