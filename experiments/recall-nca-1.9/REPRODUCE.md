# Reproduce Recall NCA 1.9

For the interactive comparison, open [Recall NCA 1.9.html](viewer/Recall%20NCA%201.9.html) locally. All assets are embedded. The [lab guide](viewer/README.md) gives the browser test commands.

## Verify a downloaded archive

Extract the ZIP. Run the commands from its recall-nca-1.9 directory. Verification and scoring require Python, NumPy and Node.js on the path. The tested Windows environment used Python 3.11.6, NumPy 2.4.3 and Node 24.19.0. No training or downloads are needed with those installed.

~~~sh
python -X utf8 -B verify.py
python -X utf8 -B evaluate.py
python -X utf8 -B stress.py
python -X utf8 -B scope_checks.py
python -X utf8 -B compare.py
python -X utf8 -B verify.py
~~~

- [verify.py](verify.py) checks the model snapshot, challenge file hashes, generated JavaScript and HTML, [20 unit tests](test_recall.py), Python/JavaScript agreement and the archive’s SHA256SUMS if present. The browser comparison covers 624 panel questions and 17 additional examples. It compares answers, scores and 4,857 parsed clauses including 249 shared reports at seed 1. Two questions were rejected by both implementations. The largest score difference was below 0.00001. See [measurements](results/parity.json).
- [evaluate.py](evaluate.py) writes the question, sentence and decision CSVs in [results](results/) and [scores.json](results/scores.json). The six historical panels keep their original question protocol. In both new panels, a line beginning with a question mark is an external probe. Ask it on a copy, then advance the original seven silent ticks. A question inside a speaker’s turn still supplies conversational context. The browser parity test omits the external probes from transcripts and compares settled answers. It does not require identical elapsed time.
- [stress.py](stress.py) regenerates the [controlled comparison](stress.md). [scope_checks.py](scope_checks.py) rotates all six ordered pairs of colour, city and job through six cues, two placements and five seeds. [Individual results](results/scope_checks.csv) include the intended writes, actual writes and all three answers. This is a diagnostic constructed after looking at the fresh results.
- [compare.py](compare.py) rebuilds [the first revision](first/) in a temporary directory with the shared baseline, checkpoints and first challenge set. It reproduces all four of that revision’s evaluation files byte for byte, then isolates the external probes for a second pass. It never reads the fresh test set.

Run regeneration on a working copy. File hashes can change with platform line endings and numerical library versions. The final verification checks the regenerated files against the original manifest.

## Which scores count?

Two independent authors prepared scripted challenges without access to the model. Both used 16 conversations with four speaker turns and six scored questions each. Each transcript is accompanied by expected updates in a separate file. The ordinary models only receive the utterances and question text. The scorer compares the answer strings exactly, counts report and withdrawal events with multiplicity and checks the final edit at each touched address. The oracle bypasses English extraction with the labelled updates but retains normal memory and question answering.

The [first challenge](blind/dialogues.txt) helped diagnose two problems. A scored question such as “What color does Thalen like?” could replace an actual question about Cárvi pending in the conversation. Also, the parser struggled to split parallel lists and assign short replies. [The archived first run](first/results/scores.json) used the original scoring protocol. It is superseded. These are development results across five checkpoints.

| First challenge | 1.8 answers | 1.9 answers | 1.8 exact turns | 1.9 exact turns |
|---|---:|---:|---:|---:|
| Original scorer and first parser | 288/480 | 393/480 | 166/320 | 246/320 |
| Independent probes and first parser | 298/480 | 408/480 | 171/320 | 261/320 |
| Independent probes and revised parser | 298/480 | 480/480 | 171/320 | 313/320 |

The primary [fresh conversations](final/dialogues.txt) and [labels](final/facts.json) were held back until [the revision was frozen](freeze.json). The scorer verifies both sets against their supplied SHA-256 digests. No changes to that model or scorer followed the final evaluation. The two challenges differ in difficulty. Use paired results from the same set.

Five runs use matching seeds 1 through 5 throughout. Seed 0 was reserved for development. For each comparison, average the paired differences within each of the 16 scripts over seeds and questions or turns. Draw 10,000 samples of 16 whole scripts with replacement using NumPy seed 18027. The reported 95% intervals are the 2.5th and 97.5th percentiles of the resulting mean differences.

The [previous](previous/) folder contains the inference files, earlier question sets and weights from [published Recall 1.8](https://github.com/f2i-com/neuralautomata.com/tree/08208cb84befcae65094784b7cc2d74962227578/experiments/recall-nca-1.8), with package imports adjusted. The earlier 60-question sets and the two 96-question sets are regression checks. The new selector is bypassed in the last-only and copy-all controls. Both still require available grid evidence. The local control clears the new addresses and subject group between turns but keeps the inherited reader’s context.

## Rebuild or train

The [English grammar](ellipsis.py) proposes the recipient, auxiliary and scope cue. [The session](dialogue.py) derives up to six candidate addresses and checks cell zero. It accepts a value only if its signal is at least 0.999 with less than 0.001 mass elsewhere. [The selector](scope.py) scores 30 features through a 48-unit ReLU layer and one sigmoid, totalling 1,537 parameters. To rebuild the JavaScript and standalone HTML from the saved weights, run the following commands.

~~~sh
python -X utf8 -B export.py
python -X utf8 -B viewer/pack.py
python -X utf8 -B bundle.py
~~~

Training is optional. In a separate copy, use PyTorch 2.11.0 on CPU and run `python -X utf8 -B train.py`. This overwrites the six checkpoints. Small changes in weights invalidate the frozen comparison. Retain the originals for reproducing the results.

[train.py](train.py) samples 24,000 anonymous groups with 67,037 candidates from 19 structures using seed 19001. The rightmost main subject controls bare continuations, with auxiliary agreement and explicit restrictions. Synthetic labels implement this policy directly. The optimizer is AdamW with learning rate 0.018 and binary cross-entropy on logits, 1,200 batches of 384 for each initialization. A separate sample using seed 19002 contains 2,500 groups from nine other structures and 11,694 candidates. All six models made zero synthetic validation errors. This measures recovery of the generated policy with clean inputs. Real English still requires correct parsing, referent choice and scope.
