# Reproduce Language NCA 1.16

The [standalone lab](viewer/Language%20NCA%201.16.html) runs without installation. For the Python studies, open a terminal in this directory with an isolated Python environment and Node.js on the path. We tested with Python 3.11.6 and Node.js 24.19.0. The experiment includes the feature weights, trained checkpoints, browser scripts and SoftN bundle. No corpus or private XDB file is required.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 verify.py --saved
python -B -X utf8 verify.py --node --audit
~~~

The fast check validates all three input locks, the archive manifest when present, viewer exports, trace summaries, and unit tests. The full command also recomputes the predictions and XDB trials, replays both public 1.15 controls and the development rerun, regenerates the training stream hashes, and compares JavaScript against both sets of Python traces. Floating scores must differ by less than 0.0001. Keep Python assertions enabled.

See the [review study](review_study/README.md) for the follow-up validator training and evaluation commands. The full verification includes the review benchmark, the fixed-proposal comparison and four earlier panels.

## Individual checks

~~~sh
python -B -X utf8 freeze.py
python -B -X utf8 -m refinement.freeze
python -B -X utf8 -m eval.overlap116
python -B -X utf8 -m eval.score116
python -B -X utf8 -m eval.continuity116
python -B -X utf8 -m eval.development116
python -B -X utf8 -m refinement.overlap
python -B -X utf8 -m refinement.score
node eval/parity116.cjs
node refinement/parity.cjs
~~~

The scoring commands rewrite reports and compressed traces. Use `verify.py` to compare against the distributed results without rewriting them. The first study uses the original 1.16 controller. The second compares the final application against that controller and 1.15.

## Training in a separate working copy

~~~sh
python -B -X utf8 train116.py --seeds 11 23 47
python -B -X utf8 -m refinement.fit --seeds 11 23 47
python -B -X utf8 writer116.py
python -B -X utf8 -m refinement.editor
python -B -X utf8 viewer/pack.py
~~~

Training replaces checkpoints. The second trainer loads the corresponding first-pass reply weights. Both trainers select CUDA when available and support `--device cpu`. A different hardware or software stack may change the fitted parameters. The distributed locks intentionally detect those changes. Keep the original experiments for comparison. Use new held-out conversations for further tuning.

The [viewer guide](viewer/README.md) covers the optional Playwright tests. [Chat](CHAT.md) explains the command-line walkthrough. Run `python -B -X utf8 bundle.py` to build a reproducible ZIP including per-file hashes. Keep personal XDB exports outside the source directory.
