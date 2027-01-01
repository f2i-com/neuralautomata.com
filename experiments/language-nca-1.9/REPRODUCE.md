# Reproduce Language NCA 1.9

[Open the standalone page](viewer/Language%20NCA%201.9.html) directly in a browser. No server or installation is required. It includes the models, evidence check, XDB service, cellular rule and fonts. See the [lab guide](viewer/README.md) for the browser tests.

## Local chat

Use Python 3.11 with the [listed dependencies](requirements.txt) and Node.js on PATH. Run commands from the experiment directory. Package installation can require network access. Inference, tests and database replay can run offline on CPU.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 -m guard.chat
~~~

Try these reports. For each proposed update, check the action and type y to accept. Press Enter to decline. The extra evidence check applies to proposed side-detail reports. A held report leaves memory unchanged.

~~~text
Mia: [2012] Alice lives in Perth.
Mia: [2012] Alice is trusted by Lance.
Mia: [2016] Alice lives in Sydney, as far as I know.
Where does the person Lance trusts live?
Mia: [2018] I forget the street, but Alice lives in Sydney.
Where does the person Lance trusts live?
As of 2017, where does the person Lance trusts live?
/quit
~~~

With the three definite reports approved, expect Perth, Sydney and Perth. To persist a session, choose a fresh path outside the experiment directory. Run the same command again to reload it.

~~~sh
python -B -X utf8 -m guard.chat --xdb ../example-chat.json
~~~

The plaintext file includes names, source labels, evidence and the XDB image. Use a single writer. Saving does not retrain the model. The browser’s raw XDB export and a chat session file have different wrappers. See [XDB storage](XDB.md) for details.

For the original first study, `python -B -X utf8 chat.py --demo` runs a temporary scripted example without the extra check. The original `chat.py` applies approved actions directly in memory and asks for confirmation in saved CLI sessions. The reviewed variant above asks even in a temporary session.

## Verify the distributed results

~~~sh
python -B -X utf8 verify.py --audit --node
~~~

The default verifier checks the experiment inputs, archive hashes when extracted, browser exports, saved results and regression counts. It reruns both writer studies, compares the original 1.8 decisions, verifies database readback and runs the unit tests. The audit flag also regenerates the complete normalised wording comparisons. The Node flag additionally checks browser inference against 2,880 Python decisions, evidence spans and approved database actions. Node is always needed for XDB. Do not use Python’s optimisation flag, which would disable assertions.

## Regenerate the evidence

Use a disposable working copy for regeneration. These commands replace results, and regenerated numeric formatting or compression can change the file hashes. Keep an untouched extraction for verification.

~~~sh
python -B -X utf8 -m eval.overlap19
python -B -X utf8 freeze.py
python -B -X utf8 -m eval.score19
python -B -X utf8 -m guard.evaluate
python -B -X utf8 -m eval.regression19
python -B -X utf8 -m eval.dialogue
python -B -X utf8 -m eval.preservation17
node eval/parity19.cjs
~~~

The first study recreates the matched controls and the 72-set panel. The second checks wording overlap and runs the new panel and first-panel replay. The [original dialogue checks](results/dialogue.json) involve 60 familiar conversations. The [reader controls](results/preservation17.json) start from supplied operations, with 600 edited worlds, 2,700 middle-verb questions and 600 dated paths through six reads.

## Retrain in a separate copy

The original lexical features are included. No external corpus or private data is needed. These commands overwrite checkpoints in that copy. Original frozen hashes will reject drift, and GPU arithmetic can differ across hardware.

~~~sh
python -B -X utf8 train19.py
python -B -X utf8 writer19.py
python -B -X utf8 -m guard.detail
python -B -X utf8 viewer/pack.py
~~~

The writer trains seeds 11, 23 and 47. The span model reuses part of the seed 11 stream. Both default to CUDA if available. The writer accepts `--device cpu`. The included [SoftN bundle](viewer/xdb18.js) needs no SDK checkout unless rebuilding that service.

Run `python -B -X utf8 bundle.py` from a clean directory to create Language-NCA-1.9.zip. Keep personal files and chat exports outside the experiment tree. The archive includes an inventory of file hashes.
