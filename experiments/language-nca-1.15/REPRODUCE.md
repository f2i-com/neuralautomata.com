# Reproduce Language NCA 1.15

The [standalone lab](viewer/Language%20NCA%201.15.html) runs offline. [The lab guide](viewer/README.md) includes the optional Playwright tests. For the terminal and study, use Python 3.11 and Node on your path. The original runs used Python 3.11.6 and Node 24.19.0.

## Check a clean copy

From this directory, install the [pinned packages](requirements.txt) in an isolated environment. The bundled SoftN XDB service uses Node even in the Python-only study checks. No corpus or training cache is required.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 verify.py
~~~

Keep assertions enabled. Verification checks both manifests, archive checksums when present, model exports, review rules and packed HTML. It recomputes both primary studies, reads back XDB in temporary files, compares all decisions and reply branches, repeats earlier controls, then runs unit tests.

~~~sh
python -B -X utf8 verify.py --audit --node
~~~

The audit regenerates training streams for both overlap tests. The Node option checks the two portable networks and XDB operations against Python with a numerical tolerance of 0.0001. The revised JavaScript comparison also verifies the number of proposals removed by the extra application check. For a quicker check, `python -B -X utf8 verify.py --saved` recomputes summaries from stored traces and repeats the application checks and unit tests. It skips the main inference runs and historical comparisons.

## Recreate the study outputs

These commands replace result files. Use a scratch copy. Reproduce the first study before the second. The second study includes the original as a control.

~~~sh
python -B -X utf8 freeze.py
python -B -X utf8 -m eval.overlap115
python -B -X utf8 -m eval.score115
python -B -X utf8 -m eval.continuity115
python -B -X utf8 -m eval.speech115
node eval/parity115.cjs
python -B -X utf8 -m revision.freeze
python -B -X utf8 -m revision.overlap
python -B -X utf8 -m revision.score
python -B -X utf8 -m revision.continuity
python -B -X utf8 -m eval.review115
python -B -X utf8 -m eval.transfer
node revision/parity.cjs
~~~

The [terminal walkthrough](CHAT.md) uses the revised model. Keep private chats and raw XDB exports outside this directory.

## Train new models

Use a separate working copy. The commands replace weights, fit logs and exports. Training defaults to CUDA when available and can take substantially longer on CPU. Library and device differences can change results. The frozen scorers deliberately reject altered study inputs. Use a fresh protocol and new test wording for further research.

~~~sh
python -B -X utf8 train115.py --seeds 11 23 47
python -B -X utf8 writer115.py
python -B -X utf8 -m revision.fit --seeds 11 23 47
python -B -X utf8 -m revision.writer
python -B -X utf8 review115.py
python -B -X utf8 viewer/pack.py
~~~

Each JavaScript model exporter selects seed 11. The offline lab loads the revised one. Running `python -B -X utf8 bundle.py` from the unchanged study builds Language-NCA-1.15.zip. It checks local Markdown links and archived file bytes and includes a SHA256SUMS manifest.
