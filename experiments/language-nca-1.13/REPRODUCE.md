# Reproduce Language NCA 1.13

The [standalone lab](viewer/Language%20NCA%201.13.html) runs offline without an installation. The [browser tests](viewer/README.md) use Playwright.

## Verify the study

Run from this directory with Python 3.11 and Node on your path. The original run used Python 3.11.6 and Node 24.19.0. Install the [pinned dependencies](requirements.txt) in an isolated environment. The checkpoints, word features and SoftN XDB service are included.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 verify.py
~~~

Keep assertions enabled. Verification checks the archive manifest when present, frozen inputs, the scorer repair, fit metadata, JavaScript export and packed HTML. It recreates the XDB study in temporary storage, compares the traces and continuity report, then runs the unit tests. No training cache is needed.

~~~sh
python -B -X utf8 verify.py --audit --node
~~~

The audit repeats all three training message streams and checks their hashes and overlap with the challenge. The Node comparison covers all 960 primary reports, numerical scores within 0.0001, saved event links, questions, spans, approvals and the appended operations after reopening XDB. Both runtimes check that the post-study review rule leaves the independent panel unchanged. Ordinary XDB tests also need Node.

## Run individual components

The evaluation commands below replace the corresponding results files. Run the overlap check before scoring. Use a separate working copy when regenerating files.

~~~sh
python -B -X utf8 freeze.py
python -B -X utf8 -m eval.overlap113
python -B -X utf8 -m eval.score113
python -B -X utf8 -m eval.continuity113
node eval/parity113.cjs
python -B -X utf8 chat113.py
~~~

Follow the [chat walkthrough](CHAT.md) for a persistent session. Keep saved chats and XDB exports outside this directory. The terminal uses a chat wrapper with the name registry and the browser exports a raw XDB image.

## Train additional models

Use a scratch copy. These commands overwrite checkpoints, fit logs, model exports and the packed lab. Training uses CUDA when available and can be substantially slower on CPU. Results can vary by device and library build. The frozen scorer rejects changes to the original models. Use a new protocol and independent examples for further experiments.

~~~sh
python -B -X utf8 train113.py --seeds 11 23 47
python -B -X utf8 writer113.py
python -B -X utf8 viewer/pack.py
~~~

The lab exporter selects seed 11. To rebuild the original archive on the same software stack, run `python -B -X utf8 bundle.py` from a clean copy. It checks Markdown links and every file in Language-NCA-1.13.zip, including the generated SHA256SUMS manifest.
