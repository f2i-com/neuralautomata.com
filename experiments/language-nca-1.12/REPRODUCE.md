# Running Language NCA 1.12

Open the downloaded [standalone HTML](viewer/Language%20NCA%201.12.html) locally. The models and XDB runtime are embedded. Use the [lab guide](viewer/README.md) for examples and optional Playwright tests.

## Terminal and verification

Run from this directory using Python 3.11 and Node.js on the path. The study used Python 3.11.6 and Node 24.19.0. In a separate environment, install the [pinned packages](requirements.txt).

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 chat112.py
~~~

Follow [CHAT.md](CHAT.md). Use fictional data. For a persistent chat choose a new file outside the study directory. The bundled runtime runs offline once dependencies are installed.

~~~sh
python -B -X utf8 verify.py
~~~

Leave assertions enabled. Verification checks both manifests, the archive checksums when available, the packed HTML and both JavaScript model exports. It replays both experiments including XDB and the cellular reads, compares the saved traces, repeats the continuity checks and runs unit tests.

~~~sh
python -B -X utf8 verify.py --audit --node
~~~

The audit option also regenerates the training streams for both overlap checks. The Node option compares both JavaScript models with Python on all 768 conversations, including the message types, decisions, spans, questions and XDB outcomes. Maximum permitted score difference is 0.0001. Node is also required for ordinary XDB tests.

## Inspect the lab model

[Original study](results/score112.json) and [expanded classifier](results/expanded112.json) contain aggregate counts. The two sets of compressed JSON lines retain conversation text, gold actions, predicted decisions and replayed paths. For example, inspect the first conversation from the classifier used by the lab.

~~~python
import gzip, json
with gzip.open("results/expanded112.jsonl.gz", "rt", encoding="utf8") as f:
    trial = json.loads(next(f))
print(trial["turns"])
print([r["kind"] for r in trial["decision"]["routes"]])
print(trial["expected"], trial["predictions"]["1.12"])
~~~

## Regenerate results

Work in a separate copy. These commands overwrite results and check the frozen inputs.

~~~sh
python -B -X utf8 freeze.py
python -B -X utf8 -m eval.overlap112
python -B -X utf8 -m eval.score112
python -B -X utf8 -m routing.evaluate --audit
python -B -X utf8 -m eval.continuity112
node eval/parity112.cjs
node eval/parity112.cjs --expanded
~~~

The original classifier and reference weights are loaded by [Writer112](writer112.py). The lab and chat use [Conversation](routing/model.py), which loads the expanded message classifier and retains the original 1.12 reference network. Both paths run the same decision code. The original and revised browser exports are stored separately.

## Train new checkpoints

Use a scratch copy. The commands below replace weights and fit logs. The lab exporter selects seed 11. Training uses CUDA when available and can take much longer on CPU. Results may vary by device and library build. The frozen evaluations intentionally reject altered parameters. Use fresh test language for new experiments.

~~~sh
python -B -X utf8 train112.py --seeds 11 23 47
python -B -X utf8 -m routing.train
python -B -X utf8 writer112.py
python -B -X utf8 -m routing.model
python -B -X utf8 viewer/pack.py
~~~

In an unchanged study directory, run `python -B -X utf8 bundle.py` to generate Language-NCA-1.12.zip. The packager checks local Markdown links, includes SHA256SUMS and verifies each archived file.
