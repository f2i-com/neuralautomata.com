# Run Language NCA 1.2 locally

Open [the single-file lab](viewer/Language%20NCA%201.2.html) in a browser. It works offline. Select **Direction** to compare the two possible readings of trust, or **Paths** to switch between four wordings while preserving the facts. The [viewer guide](viewer/README.md) describes the graph, the two models and the cellular replay.

## Give the reader your own facts

Use a terminal in this directory. The tested environment used Python 3.11.6, PyTorch 2.11.0, NumPy 2.4.3, Tokenizers 0.22.2 and Node 24.19. The CPU is sufficient for all inference. Node is used for JavaScript checks. Package installation may require internet access.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 chat.py --demo
python -B -X utf8 chat.py --names Lance Alice Dana Orla Mara --sources Mia Jin
~~~

In the interactive session, enter one line at a time.

~~~text
Mia: Lance trusts Alice.
Mia: Alice trusts Dana.
Who is trusted by Alice?
Who trusts Alice?
Jin: Orla trusts Alice.
Who trusts Alice?
Mia: Alice follows Mara.
Mia: Mara lives in Darwin.
What city does the person Alice follows call home?
Mia: Actually, Hobart.
Where does she live?
Mia: Dana lives in Perth.
How about Dana?
And Mara?
~~~

The first two answers should be Dana and Lance. With Jin’s report the next answer includes Lance and Orla. The city answers should be Darwin, Hobart, Perth and Hobart. Use `/reset` to clear the grid and dialogue state and `/quit` to finish. Inspect the displayed writes and read paths. Registered names must be single words. The ordinary limits are four speakers and twelve people.

## Verify and package

~~~sh
python -B -X utf8 verify.py
python -B -X utf8 bundle.py
~~~

The verifier checks the original hashes from both experiments and replays all 4,020 questions with the selected CPU model. It compares predictions and word decisions, rechecks the changed evidence for both independent panels, verifies the browser package against the source and runs the unit tests. An extracted release also contains a SHA256SUMS file for every other packaged file. The bundler skips other ZIP archives, training caches and hidden files.

## Reproduce the measurements

Run from a separate copy if you want to preserve the distributed evidence. The scripts write to results. Begin with the commands above before changing any files.

~~~sh
python -B -X utf8 -m eval.bench
python -B -X utf8 -m eval.transfer
python -B -X utf8 -m eval.dialogue
python -B -X utf8 -m eval.history
python -B -X utf8 -m eval.shared
python -B -X utf8 -m eval.lengths
python -B -X utf8 -m eval.stress
~~~

The first command runs the original sealed comparison. The second scores both rounds, the simple deferral baseline and both JavaScript exports. The final two commands run the expanded single-source experiment up to 48 reads and an exploratory wording stress test. The standard chat and browser still use six reads. See [lengths](LENGTHS.md), [shared memory](SHARED.md) and [historical regression](HISTORY.md) for the exact controls.

## Retrain the heads

Use a disposable copy. Training rewrites checkpoints and metrics. The release hashes are intended to fail after retraining. All data needed to train the new heads is local. The tokenizer and frozen decoder are embedded in viewer/weights.js. The original experiment used CUDA and three seeds. The following commands retrain all first-round heads and the three expanded heads, export the deployed weights and rebuild the standalone HTML.

~~~sh
python -B -X utf8 train.py
python -B -X utf8 train_expanded.py
python -B -X utf8 -c "from flex import export; from pathlib import Path; Path('viewer/expanded.js').write_bytes(export('pooled_multi-11'))"
python -B -X utf8 viewer/pack.py
~~~

For the deployed recipe alone, run the second command with `--seeds 11` and then the export and build commands. The earlier export.py is for the first study only. Numerical results and times may differ across machines. Both independent sets are now visible. Further tuning needs fresh data for independent claims.
