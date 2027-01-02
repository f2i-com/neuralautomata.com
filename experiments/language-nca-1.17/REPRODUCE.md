# Reproduce Language NCA 1.17

Open [the standalone viewer](viewer/Language%20NCA%201.17.html) directly in a browser. For [terminal chat](CHAT.md) and the experiments, use the experiment directory, a Python environment and Node.js on the path. The study was run with Python 3.11 and Node.js 24. No network is needed once the packages are installed.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 verify.py --saved
python -B -X utf8 verify.py --audit --node
~~~

Keep Python assertions enabled. The first check validates the frozen inputs, packed HTML, weights, saved traces, summaries, archive hashes when present, and tests. The full command regenerates the three training streams and overlap reports, runs both evaluation panels and earlier controls, and compares the browser and Python results. It allows floating-point differences below 0.0001. XDB runs in disposable storage.

## Individual studies

These commands rewrite the generated results. Use the verification command above to compare them without rewriting.

~~~sh
python -B -X utf8 -m stance.freeze
python -B -X utf8 -m stance.overlap
python -B -X utf8 -m stance.score
node stance/parity.cjs
python -B -X utf8 -m eval.contrast117
node contrast117/parity.cjs
python -B -X utf8 -m eval.continuity117
~~~

## Training in a separate copy

~~~sh
python -B -X utf8 -m stance.train --seeds 11 23 47
python -B -X utf8 -m stance.writer
python -B -X utf8 viewer/pack.py
~~~

The trainer selects CUDA when available. Use `--device cpu` for a CPU run. Training replaces checkpoints and may produce different bytes on a different stack. The original locks intentionally detect changes. Keep the distributed weights and results for comparison. Use a new evaluation set after making changes.

The [lab guide](viewer/README.md) explains the Playwright tests. Run `python -B -X utf8 bundle.py` to build the ZIP with a SHA-256 manifest. Store personal XDB files outside the experiment folder.
