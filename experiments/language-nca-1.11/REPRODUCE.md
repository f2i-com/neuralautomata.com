# Reproduce Language NCA 1.11

Open the downloaded [standalone HTML](viewer/Language%20NCA%201.11.html) locally for the browser experiment. No setup or server is needed. See [the viewer guide](viewer/README.md) for examples and optional Playwright checks.

## Python and Node

Run from this directory. The study used Python 3.11.6 and Node 24.19.0. Install the [pinned dependencies](requirements.txt) in a separate Python environment. Node must be on the path because the Python adapter runs the bundled SoftN XDB service. The supplied study works offline once dependencies are installed.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 chat111.py
~~~

In a new chat, enter the following one line at a time.

~~~text
Mia: /begin [2018]
Mia: Alice lives in Sydney.
Mia: Dana works as an artist.
Mia: Thanks for waiting.
Mia: /later The city is right, but I'm not sure about the job.
unsure
approve
Where does Alice live?
What is Dana’s job?
/quit
~~~

Check that the clarification asks about Dana and the approval concerns Alice. In a fresh chat, expect Sydney and Unknown. For persistent chats and interleaved speakers, see [CHAT.md](CHAT.md). Use fictional data and keep chat files outside the study directory.

## Check the results

~~~sh
python -B -X utf8 verify.py --audit --node
~~~

Leave Python assertions enabled. Verification checks frozen input hashes, the archive manifest if present, the browser export, three fitted models, the main study, every stored trace, XDB readbacks, prior failure cases, longer buffers and unit tests. The audit option regenerates the training streams. The Node option replays the JavaScript model on 768 independent conversations and checks scores within 0.0001, spans, labels, questions and all three XDB branches. The browser tests are separate.

To inspect exact inputs and outputs, read [the traces](results/traces111.jsonl.gz) as gzip-compressed JSON lines. Each contains the earlier turns, later message, registry, expected operations, model decisions, comparison results and storage trials.

~~~python
import gzip, json
with gzip.open("results/traces111.jsonl.gz", "rt", encoding="utf8") as f:
    row = next(r for r in map(json.loads, f)
               if r["id"] == "D025" and r["variant"] == "both")
print(row["turns"], row["followup"])
print(row["expected"], row["predictions"]["1.11"])
~~~

## Regenerate reports

The following commands overwrite the results. Use a separate copy.

~~~sh
python -B -X utf8 freeze.py
python -B -X utf8 -m eval.overlap111
python -B -X utf8 -m eval.score111
python -B -X utf8 -m eval.errors111
python -B -X utf8 -m eval.probes111
node eval/parity111.cjs
~~~

## Training and export

In a scratch copy, the following commands train the later-message model, export the primary seed to JavaScript and repack the browser lab.

~~~sh
python -B -X utf8 train111.py --seeds 11 23 47
python -B -X utf8 writer111.py
python -B -X utf8 viewer/pack.py
~~~

Training defaults to CUDA if available. Use `--device cpu --seeds 11` for one CPU run. Retraining replaces weights and fitting logs. Device and library differences can change results. The frozen study intentionally detects changed checkpoints. Keep the supplied results with the original weights and assess revised models on fresh follow-ups.

Run `python -B -X utf8 bundle.py` in a clean study directory to build Language-NCA-1.11.zip. It checks the local documentation links, includes SHA256SUMS and validates every archived file. The archive excludes caches, previous archives and training scratch directories.
