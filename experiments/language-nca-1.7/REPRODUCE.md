# Run Language NCA 1.7

[Open the standalone experiment](viewer/Language%20NCA%201.7.html) directly in a current browser. The weights and scripts run locally. The [lab guide](viewer/README.md) covers the controls, rebuilding the single file and automated browser tests.

## Use your own dated reports

From the experiment directory, use Python 3.11 with the [listed packages](requirements.txt). The tested environment used Python 3.11.6, PyTorch 2.11.0 with CUDA 12.8 for training, NumPy 2.4.3, Tokenizers 0.22.2 and Node 24.19.0. Installing packages can require a connection. Verification and chat can run offline on CPU.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 verify.py
python -B -X utf8 chat.py --demo
python -B -X utf8 chat.py
~~~

Try a history entered out of order.

~~~text
Mia: [2021] Orla lives in Hobart.
Mia: In 2008, Orla lived in Perth.
Question number 2012. Where does Orla live?
For ticket 2021, where did Orla live in 2012?
Where did Orla live in 2007?
~~~

The expected answers are Hobart, Perth and Unknown. Use a bracketed effective year before a familiar present-tense report for the most predictable writes. The wrapper also accepts “In YEAR,” or “As of YEAR,” and converts a short list of past-tense verbs for the existing statement reader. Inspect the interpreted write. For a dated retraction try `Mia: [2022] I retract that Orla lives in Hobart.` A retraction clears that source’s value until another write. Undated reports apply to the latest view only.

End questions with a question mark. Use /reset to clear the in-memory session and /quit to exit. The defaults include Lance, Alice and Orla and sources Mia and Jin. Use --names and --sources to set up to 12 one-word names and four sources. Values for attributes come from the fixed [vocabulary](lnca/tokens.py). There is no persistent server database.

## Replay the study

Run `python -B -X utf8 verify.py --node` for a fresh JavaScript comparison as well. The verifier checks the ZIP manifest when present, study input hashes, the packed lab, primary scores and traces across three seeds, date shifts, archived plans, standard controls and unit tests. It checks the saved length and overlap inputs. The commands below regenerate reports, so use a separate working copy and keep assertions enabled.

~~~sh
python -B -X utf8 -m eval.score
python -B -X utf8 -m eval.shifts17
python -B -X utf8 -m eval.legacy17
python -B -X utf8 -m eval.preservation17
python -B -X utf8 -m eval.overlap17
python -B -X utf8 -m eval.audit
python -B -X utf8 -m eval.dialogue
python -B -X utf8 -m unittest discover -s tests
~~~

The main scorer requires Node, and the date shifts use its traces. The overlap audit regenerates the training streams. The audit checks earlier deep paths through 48 reads with expanded registries. Dialogue tests cover scripted updates and inverse matches.

## Train a separate replication

Use a disposable copy. The training command replaces checkpoints and fit records. It defaults to all three seeds. Pass --seeds 11 for one seed or --device cpu to change device. The earlier decoder and parent weights are included.

~~~sh
python -B -X utf8 train17.py
python -B -X utf8 reader17.py
python -B -X utf8 viewer/pack.py
~~~

Training may produce different hashes on other machines. Preserve the original manifest and reports. In a separate replication folder, move the copied freeze.json and SHA256SUMS aside and run `python -B -X utf8 freeze.py --initialize` before regenerating reports for a full three-seed run. A single-seed rerun leaves the two supplied controls untouched. New model choices based on these published test items need independent questions to establish generalisation.

Run `python -B -X utf8 bundle.py` to build the deterministic ZIP with a file manifest. Temporary caches and earlier ZIP files are excluded.
