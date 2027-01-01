# Running Language NCA 1.10

## Open the lab

Open [Language NCA 1.10.html](viewer/Language%20NCA%201.10.html) locally. The packed file runs by itself. To edit the browser code, use [the unpacked version](viewer/index.html) and follow the [viewer guide](viewer/README.md).

## Run the Python study

Use Python 3.11 and Node.js on your path. The study was checked with Python 3.11.6 and Node 24.19.0. Install the [pinned packages](requirements.txt) in a separate environment and run from this directory. The weights, tokenizer and XDB runtime are bundled. Node runs SoftN XDB even in the Python tests.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 chat110.py
~~~

Follow the [chat guide](CHAT.md) to test a saved history. The old `chat.py` supplies shared reading and storage functions. Use `chat110.py` for the new writer.

## Verify the supplied results

~~~sh
python -B -X utf8 verify.py --audit --node
~~~

The default verification checks frozen input hashes, the archive manifest if present, browser exports, all three writer fits against their recorded digests, the independent decisions, simulated XDB sessions, per-report traces, token localization, follow-up probes and unit tests. It does not train a new model. Leave assertions enabled.

- `--audit` replays all training streams and checks [the wording comparison](OVERLAP.md).
- `--node` compares the JavaScript decisions, token marks, clarification questions, scores and XDB replay with the Python traces. The score tolerance is 0.0001. The original comparison found a maximum difference below 0.000006 and matching discrete outputs across 960 reports.
- The optional [real browser tests](viewer/README.md) use Playwright and its browser installations. They run the packed and unpacked lab with external requests blocked.

## Inspect or regenerate results

[score110.json](results/score110.json) contains the main counts. [traces110.jsonl.gz](results/traces110.jsonl.gz) contains one JSON object per report with the original wording, name mapping, expected actions, predicted scores, token indices, comparison outputs and all three XDB outcomes. Use the following example to see a missed question.

~~~python
import gzip, json
with gzip.open("results/traces110.jsonl.gz", "rt", encoding="utf8") as rows:
    report = next(r for r in map(json.loads, rows)
                  if r["id"] == "Q006" and r["variant"] == "second")
print(report["text"])
print(report["expected"], report["predictions"]["1.10"])
~~~

Run these commands in a separate copy to regenerate the reports. The scorer checks [the input manifest](eval/frozen110.json) before evaluation. The follow-up attachment probes were added after the main study.

~~~sh
python -B -X utf8 freeze.py
python -B -X utf8 -m eval.overlap110
python -B -X utf8 -m eval.score110
python -B -X utf8 -m eval.localize110
python -B -X utf8 -m eval.attachment110
node eval/parity110.cjs
~~~

## Train a separate writer

Use a scratch copy. Training replaces the selected weights and fit records. The default device is CUDA when available or CPU otherwise. A different device or library build may change numerical results. The original manifest intentionally rejects changed checkpoints. Keep the original measurements and integrity files with the original model. Use fresh independent examples for a new study.

~~~sh
python -B -X utf8 train110.py --seeds 11 23 47
python -B -X utf8 writer110.py
python -B -X utf8 viewer/pack.py
~~~

The exporter embeds seed 11. To try just that seed on CPU use `python -B -X utf8 train110.py --device cpu --seeds 11`. Check the new writer in chat or in the rebuilt lab.

## Package a clean copy

Run `python -B -X utf8 bundle.py` in the unchanged study directory. It validates local Markdown links, writes `Language-NCA-1.10.zip`, adds SHA256SUMS and checks every archived file. Keep exports, logs and personal data outside the study tree.
