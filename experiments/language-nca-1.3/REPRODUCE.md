# Run Language NCA 1.3

Open [Language NCA 1.3.html](viewer/Language%20NCA%201.3.html) directly in a browser. It includes the weights, scripts and fonts. Try **Nested** and **Sequential** without changing the reports. Then switch **Reroute** on, inspect the numbered words and use **Save trace** to export the result. See the [viewer guide](viewer/README.md) for browser tests and controls.

## Test your own statements

Run the following commands in the experiment folder. The tested environment used Python 3.11.6, PyTorch 2.11.0, NumPy 2.4.3, Tokenizers 0.22.2 and Node 24.19. A CPU is sufficient for inference. Installing packages may require a network connection.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 verify.py
python -B -X utf8 chat.py --demo
python -B -X utf8 chat.py
~~~

Try these lines in the interactive session.

~~~text
Mia: Lance trusts Alice.
Mia: Alice helps Orla.
Mia: Orla lives in Perth.
Find the person helped by the person trusted by Lance. Where does that person live?
Mia: Orla lives in Hobart.
Find the person helped by the person trusted by Lance. Where does that person live?
Jin: Orla lives in Darwin.
Find the person helped by the person trusted by Lance. Where does that person live?
~~~

Check for **Perth**, **Hobart** and **The sources disagree**, in that order. The last trace stops at Conflict. The log shows the actual interpreted writes. Use `/reset` to clear the grid and `/quit` to exit. Select up to 12 one-word names and four sources with `--names Lance Alice Orla --sources Mia Jin`. The reader expects a single registered start and up to six reads. It does not support arbitrary facts, unrestricted pronouns or all phrasings.

## Inspect or regenerate the measurements

`verify.py` checks the archive manifest when present, 61 frozen inputs, the browser build, the final length study's input hashes and the unit tests. It regenerates 4,584 inputs, runs the selected head on CPU, checks all saved plans and word decisions for that head, checks score totals and replays all 144 independent paired cases through cellular and exact memory. It checks the saved browser agreement. Use the full scoring command to rerun JavaScript.

The next commands write results. Use a separate working copy to preserve the distributed files. Run with assertions enabled. Node is needed by the first command.

~~~sh
python -B -X utf8 -m eval.score
python -B -X utf8 -m eval.audit
python -B -X utf8 -m eval.dialogue
python -B -X utf8 -m eval.labels
python -B -X utf8 -m eval.overlap
python -B -X utf8 -m unittest discover -s tests
~~~

* [score](eval/score.py) evaluates all nine trained heads, the 1.2 baseline and both order controls. It tests 4,584 questions in Python and checks three plans per input in JavaScript. The stored run had zero mismatches in 13,752 comparisons. [Scores](results/scores.json) include per-depth counts and paired bootstrap intervals. The JSON files for fresh, prior and unsupported cases contain arrays. Other groups are gzip-compressed JSON Lines.
* [audit](eval/audit.py) reproduces the archived length and stress tests and adds mixed voices through depth 48. It regenerates the final counts and examples. The two early-audit files record the first run. To replay that historical version in a disposable copy, change only the `DEFAULT` constant in syntax13.py to `'syntax-11'` and rerun the audit. That copy will no longer pass the final input verification.
* [dialogue](eval/dialogue.py) uses the interactive reader. [labels](eval/labels.py) audits 10,000 training examples per recipe. [overlap](eval/overlap.py) compares the new positive set with the training text of the selected checkpoint.

## Retrain the word classifiers

Use a disposable copy. Training overwrites the weights and fit reports. Timing and numerical differences may invalidate the original input hashes. Keep the original manifest for comparison. The frozen base decoder, adapter, comparison reader and cellular rule ship with the experiment. There is no need to download a corpus or train earlier releases.

~~~sh
python -B -X utf8 train.py
python -B -X utf8 viewer/pack.py
~~~

The defaults run three recipes with seeds 11, 23 and 47, selecting CUDA if available. Pass `--device cpu` to run on CPU, or `--variants varied --seeds 11` to train only the selected checkpoint. The training script exports that head for the browser. The [protocol](protocol.json) and original [input hashes](freeze.json) identify the evaluated version. For a separate replication, preserve the distributed results elsewhere, rename the copied freeze.json and any SHA256SUMS, and run `python -B -X utf8 freeze.py --initialize` after rebuilding. Label the resulting measurements as a replication. Further model selection on the visible challenge requires a fresh independent test.

## Rebuild the archive

~~~sh
python -B -X utf8 viewer/pack.py
python -B -X utf8 verify.py
python -B -X utf8 bundle.py
~~~

The packer creates Language-NCA-1.3.zip with a SHA256SUMS file. It excludes caches, hidden files, previous archives and training runs. The browser build is also usable as a single standalone file.
