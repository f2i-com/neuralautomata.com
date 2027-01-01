# Reproduce Recall NCA 1.10

Open the [standalone lab](viewer/Recall%20NCA%201.10.html) for an interactive comparison. Both versions, the neural weights and the fonts are embedded. No server, API key or model download is required.

## Verify the study

Extract the ZIP and run these commands in the recall-nca-1.10 directory. Verification requires Python, NumPy and Node.js. The tested versions were Python 3.11.6, NumPy 2.4.3 and Node 24.19.0 on Windows. The experiment uses the 1.9 checkpoints unchanged. There is no additional training step.

~~~sh
python -X utf8 -B verify.py
python -X utf8 -B evaluate.py
python -X utf8 -B stress.py
python -X utf8 -B verify.py
~~~

- [verify.py](verify.py) checks the [frozen files](freeze.json) and the two supplied holdout digests. It verifies the generated engine and HTML, runs 14 [comparison tests](test_recall.py) and 20 [legacy tests](test_legacy.py), and compares Python with the JavaScript reader. When SHA256SUMS exists, every listed file must match.
- [evaluate.py](evaluate.py) rebuilds the four main files in [results](results/). [stress.py](stress.py) rebuilds both controlled CSVs. Work in a copy when regenerating. Platform line endings and library differences can affect byte-level checksums.
- The [parity check](results/parity.json) covers 720 panel questions and 33 extra examples at seed 1. It compares claims, errors, comparison roles, speaker evidence, scores and final answers across 5,358 parsed clauses. Both readers rejected two prompts. The maximum answer score discrepancy was below 0.00001.
- To rebuild the standalone HTML and archive, run the following commands. The [viewer guide](viewer/README.md) gives optional Python Playwright commands for browser tests.

~~~sh
python -X utf8 -B export.py
python -X utf8 -B viewer/pack.py
python -X utf8 -B bundle.py
~~~

## Experimental design

[previous](previous/) contains inference code, weights and evaluation panels from [published 1.9](https://github.com/f2i-com/neuralautomata.com/tree/19f4c46d6a859ae9c3038f8dcc4f560a714c878d/experiments/recall-nca-1.9). Python imports were made package-relative. The standalone JavaScript is the original seed 1 engine plus the comparison grammar and internal query logic. See [export.py](export.py), [reference.js](reference.js) and [route.js](route.js).

The comparison grammar supplies a recipient, named reference and two field indices. A routed query uses the same seven ticks as an ordinary question. The reader accepts a nonempty source row only if its largest component is at least 0.999, the other mass is under 0.001 and the component belongs to an allocated value. Rows peaking below 0.0000001 are treated as empty. All active sources must agree with the neural answer at the readout cell. The current speaker then writes the resolved fact through the normal 1.9 interface. Named lookups do not use a stored transcript or a list of past values.

The evaluation varies only the comparison policy within each checkpoint.

| Condition in the CSVs | Interpretation |
|---|---|
| 1.9 | Unmodified earlier reader |
| anchor | For relationship comparisons, write the reference name as the target. Attribute comparisons still use a routed lookup. |
| recent | Look up the requested field on the last active 1.9 subject, if present. |
| input | Read the named address immediately at the input cell, using the same evidence checks. |
| 1.10 | Read the named address through the routed query. |
| oracle | Pass labelled updates directly to the existing grid and ask ordinary English questions. |

The [new scripts](holdout/dialogues.txt) and [labels](holdout/facts.json) were produced independently of the implementation. Their author checked every expected answer against a state replay. The model sees each speaker’s words. The scorer and oracle alone read the expected updates. A line beginning with a question mark is an external probe. On the new set and both 1.9 sets, probes read a copy while the live grid advances seven silent ticks. Questions in speaker dialogue still influence pending replies. The six oldest sets retain the earlier live-question protocol. The browser comparison replays only questions that belong to the corresponding dialogue context and compares settled answers.

The scorer uses exact string matches for answers. For updates it compares the multiset of speaker, action, person, field and value, then checks the last edit per address. [Per-turn records](results/sentences.csv) expose missing and extra writes. The stricter [controlled test](stress.md) also checks report order and the whole final board.

Seeds 1–5 are matched across versions. The 95% intervals resample 16 complete scripts with replacement 10,000 times using NumPy seed 18027. Each script’s difference is averaged across the same questions or turns and five checkpoints. The question and turn counts include repeated trials. The original 16 scripts determine the sampling unit.

## Freeze and regression history

The first model and scorer were frozen before the independent holdout was opened. A legacy unit test then exposed a problem with “Same city for Saskia.” The comparison detector was intercepting a 1.9 shorthand that should have gone through the earlier reader. The final grammar delegates that wording back to 1.9. This was the only post-score change to the inference sources. The previous [grammar](scored/comparison.py), [model manifest](scored/freeze.json) and [result digests](scored/digests.json) are retained.

After regeneration, both model manifests differ only in comparison.py and the exported viewer/engine.js. The four main result files and both controlled result files match their original digests byte for byte. The verifier enforces these checks. None of the fresh scripts was used to fit parameters or add patterns for its errors.
