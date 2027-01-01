# Reproducing Recall NCA 1.7

Open [the lab](viewer/Recall%20NCA%201.7.html) from disk to run both language models and the three reader variants. All assets, fonts and weights are embedded. Node, Python, a server and a network connection are unnecessary for interactive use.

## Verify the delivered files

Run these commands inside an unzipped copy of the project. The test environment used Windows, Python 3.11.6, NumPy 2.4.3 and Node 24.19.0. The model runs on CPU. Use Python with UTF-8 enabled for the dialogue fixtures. Node must be available on PATH for the cross-language tests.

~~~sh
python -X utf8 -B verify.py
python -X utf8 -B -m readers.verify
~~~

The first command checks the frozen language files, panel hashes, browser export, standalone HTML, ten regression tests and 1,114 Python/JS prompts. It also checks the archive manifest when present. The same 2,676 clause decisions and all valid top answers matched. One shared rejection counts separately. The maximum absolute probability difference was below 0.00001. The second command rebuilds the independent reader export and checks 380 tensor fixtures, 9,100 interactive frames and 4,160 mixing observations.

The lab uses seed 1. In a transcript, an embedded question establishes focus in one tick. In a live Python scoring run, each scored question is a seven-tick read. Browser parity tests replay prior questions in the transcript to restore context. They compare decoded inputs, final answers and probabilities after routing. They do not equate elapsed ticks between those two protocols.

## Regenerate the evidence

Work in a copy because the following commands write results. The delivered files preserve the original measurements. Model training with PyTorch 2.11.0 is optional. No external datasets or pretrained language services are required.

~~~sh
python -X utf8 -B evaluate.py
python -X utf8 -B analysis.py
python -X utf8 -B identity.py
python -X utf8 -B -m readers.fixtures
python -X utf8 -B -m readers.evaluate
python -X utf8 -B -m readers.histories
python -X utf8 -B combined.py
~~~

- [evaluate.py](evaluate.py) reads five matched checkpoints, both archived panels, the first new panel and the independent replication. Each scored question is evaluated even after a rejected input. Raw decisions and paired predictions go to [results](results/).
- [analysis.py](analysis.py) runs the archived first-pass decoder on the two newer panels using the same role weights, groups error types and resamples 12 whole scripts 10,000 times with seed 17017. The [first snapshot](first/) retains its inputs to export and evaluation. The first panel was available during revisions. The replication was opened for scoring after the revision was frozen.
- [identity.py](identity.py) evaluates explicit removal and replacement. [combined.py](combined.py) exercises the entire 96-field board and six matched controls. [Reader reconstruction](readers/README.md) gives intervention definitions, file layouts, detector limitations and commands for local cost measurements.
- [scored.json](scored.json) records file digests at the second scoring freeze. [frozen.json](frozen.json) includes a subsequent browser metadata fix for the direction shown on a rejected question. The Python scorer and learned parameters are unchanged. Original hashes and the panel digests in [verify.py](verify.py) are integrity checks, not digital signatures.

## Fit the new networks and export

~~~sh
python -X utf8 -B train.py
python -X utf8 -B export.py
python -X utf8 -B -m readers.detector
python -X utf8 -B -m readers.verify
python -X utf8 -B viewer/pack.py
~~~

The role network uses seeds 0 through 5, 180 full-batch AdamW steps at a learning rate of 0.022, ReLU and two cross-entropy losses. Seed 0 is reserved for development. Seeds 1–5 are scored. [roles.py](roles.py) contains every training template. It imports no fixture or answer file. The frozen 1.6 decoder and inherited memory weights are bundled under [base](base/), with relative Python imports. See [the published 1.6 sources](https://github.com/f2i-com/neuralautomata.com/tree/fa8eb3fbafa3b74e7babddd04f3cfc0b6a11b930/experiments/recall-nca-1.6) for the earlier training workflow. The motion diagnostic is trained separately. It has no write access to the language model or grid.

The archived role files include seven-decimal weights. Exact file checks can fail after a refit under different PyTorch versions, CPU math libraries, or line endings. Use a clean copy with the shipped weights to reproduce the scored experiment. A changed checkpoint constitutes a different run. Do not replace the reference hashes to claim an exact replay.

## Browser checks and packaging

Use Python Playwright with locally installed browsers. The test machine ran Playwright 1.62.0 with Chrome and cached Firefox and WebKit builds. Supply a browser executable with `--executable` if required by the local installation.

~~~sh
python -X utf8 -B viewer/test_viewer.py --browser chrome
python -X utf8 -B viewer/test_viewer.py --browser firefox
python -X utf8 -B viewer/test_viewer.py --browser webkit
python -X utf8 -B bundle.py
~~~

The checks cover 1366, 820, 375 and 320 pixel widths, including touch, keyboard use, editing, comparisons and JSON export. [The viewer guide](viewer/README.md) explains the Windows WebKit test mode. The packager verifies internal Markdown links and creates a ZIP containing SHA256SUMS. Extract the archive before running Python commands.
