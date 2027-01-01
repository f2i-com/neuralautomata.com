# Reproduce Recall NCA 1.11

Open [Recall NCA 1.11.html](viewer/Recall%20NCA%201.11.html) for the interactive comparison. The standalone file includes both readers, fonts and weights. The [lab guide](viewer/README.md) covers the presets and optional offline Playwright checks.

## Check a downloaded archive

Extract the ZIP and run these commands from its recall-nca-1.11 directory. The tested environment used Python 3.11.6, NumPy 2.4.3 and Node 24.19.0 on Windows. No training or network access is required when the dependencies are installed.

~~~sh
python -X utf8 -B verify.py
python -X utf8 -B evaluate.py
python -X utf8 -B stress.py
python -X utf8 -B compare.py
python -X utf8 -B chain_evaluate.py
python -X utf8 -B chain_stress.py
python -X utf8 -B replay_paths.py
python -X utf8 -B verify.py
~~~

[verify.py](verify.py) checks the model snapshot, independent data hashes, generated JavaScript, packaged HTML and SHA256SUMS when present. The 61 tests include 13 [multi-hop tests](test_paths.py), 14 [symmetric comparison tests](test_recall.py), 14 [named comparison tests](test_comparisons.py) and 20 [shared wording tests](test_legacy.py). The legacy tests use the new session and retain their original 1.9 comparison where required.

The [parity check](results/parity.json) replays 977 prompts with seed 1. It compares 6,567 clause decisions, 345 individual memory reads along question paths, unresolved links, speaker evidence, answers and numerical scores in Python and JavaScript. Both implementations reject the same six prompts. The maximum answer score discrepancy was below 2.11 × 10⁻¹⁵.

[evaluate.py](evaluate.py) rewrites the main CSVs and score summary. [stress.py](stress.py) regenerates the [controlled test](stress.md) CSVs. [compare.py](compare.py) reconstructs the initially scored reader in a separate temporary directory using the included snapshots and shared files. Use a working copy when regenerating results. Platform line endings or library versions can affect exact file hashes.

[chain_evaluate.py](chain_evaluate.py) runs both independent sets of questions, control conditions and grid interventions. [chain_stress.py](chain_stress.py) runs the controlled two-to-six-step tests. [replay_paths.py](replay_paths.py) restores the [first question reader](first_path/) in a temporary directory and checks its original results. See the [multi-hop study](MULTIHOP.md) for the distinction between the first evaluation, the development rerun and the independent replication.

## Optional training and packaging

To retrain the five small neural controllers, run `python -X utf8 -B train_control.py` in a separate working copy. This overwrites the [controller files](controllers/). A second CPU run with PyTorch 2.11.0 produced identical files for all five seeds. The 4 × 4 cellular memory weights stay fixed. The packaged lab already contains the controller for seed 1.

Rebuild the browser reader and the packaged study with the following commands.

~~~sh
python -X utf8 -B export.py
python -X utf8 -B viewer/pack.py
python -X utf8 -B bundle.py
~~~

## Reader and state

[previous](previous/) contains inference files, weights, the seed 1 engine and earlier panels from [published 1.10](https://github.com/f2i-com/neuralautomata.com/tree/565287b5152ce2f8f05ffc8d468e60676f489181/experiments/recall-nca-1.10), with package-relative Python imports. The new [English parser](language.py) recognises positively asserted comparisons, some indirect reports, withdrawals and uncertainty. [export.py](export.py) embeds its patterns into [the JavaScript grammar](grammar.js) with the [browser implementation](links.js). The neural memory and learned checkpoints are inherited without retraining.

A symmetric comparison starts two internal seven-tick queries. Each uses the existing readout at the opposite corner. A source row counts as absent below a peak of 0.0000001. An active row must have peak at least 0.999 with less than 0.001 remaining mass, a valid candidate and agreement with the neural answer when the sources agree. A disputed value retains the link for reconsideration. Degraded or unclear evidence prevents a new report. A successful comparison writes at the input cell under the comparison speaker. The value is then independent of future changes to the other person’s record.

The [Python session](symmetry.py) stores a list of open comparisons in addition to the existing discourse state. The limit is 32. A duplicate with the same field, speaker and unordered pair replaces its previous entry. A new link at capacity is skipped with an explicit status. A write or withdrawal triggers reconsideration of affected links. Links that resolve are removed before their writes can trigger more checks. This makes chains and cycles finite. Reusing a name or speaker slot clears affected pending links. Copy and save/load preserve them. The pending list never contains the answers.

## Evaluation protocol

The independent author prepared [16 scripts](holdout/dialogues.txt) and [labelled updates](holdout/facts.json) without seeing the implementation. The author validated the 96 question answers by replaying the updates. Each labelled update includes its source, person, field and value. A null value denotes a withdrawal. When a comparison resolves later, the expected write occurs on the turn that supplies the evidence and uses the **original comparison speaker**. An unresolved link creates no fact. The normal readers receive only the utterances and question text. Only the scorer and the oracle read the answer key or update labels.

The main test compares exact answer strings. Each turn’s updates must match the expected multiset, including source and repetitions, with the correct last edit at each touched address. Withdrawals match the speaker, person and field regardless of whether the parser repeats the withdrawn value. The [decision log](results/decisions.csv) retains the raw values. The turn column begins at one and linkTurn begins at zero. The separate controlled test checks complete ordered histories and final boards.

Each external question on the new panel, the 1.10 panel and both 1.9 panels reads a copy. The original advances seven silent ticks. Questions spoken in the transcript still affect the dialogue. The oldest six panels preserve their original live-question protocol. The browser test includes earlier question text only for those historical panels and compares settled answers.

The primary comparison uses seeds 1 to 5 in both readers. The two directional controls permit the first or second named person alone to supply the missing value. The instant control omits the waiting list. The no_records control uses the earlier reader for ordinary evidence, retaining symmetric comparison handling. The oracle supplies labelled updates to the same grid and asks the original questions. The 95% intervals use 10,000 paired bootstrap samples of the 16 scripts with replacement, NumPy seed 18027. All questions, turns and checkpoints for a sampled script stay together.

## Freeze history

The [original manifest](scored/freeze.json) and [original grammar](scored/language.py) preserve what was scored before the comparison panel was inspected. An offline demo regression then revealed that a pattern intended for “I heard in the paper that …” had also started requiring a connector after “I heard”. The revised [grammar](language.py) moves that requirement inside the optional source phrase. That repair changed only the grammar and its generated engine. The [current manifest](freeze.json) also covers the later multi-hop extension. The [scored snapshot](scored/) retains the earlier session, evaluator and exporter.

The original [digests](scored/digests.json) let compare.py check the initial build byte for byte. All 3,360 answer rows, 2,240 turn rows and 3,116 decision rows for the independent panel are identical across the seven conditions in both builds. The repair changed 20 older answers, all on the 1.10 panel. Both controlled CSVs have the same digests. No tuning used the mistakes on the new panel.
