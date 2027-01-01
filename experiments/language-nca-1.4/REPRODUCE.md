# Reproduce Language NCA 1.4

Open [the offline lab](viewer/Language%20NCA%201.4.html). It contains all weights, scripts, fonts and the cellular rule. The [lab guide](viewer/README.md) covers the comparisons and browser tests.

## Local conversation

Run the following commands from the experiment directory. The tested environment used Python 3.11.6, PyTorch 2.11, NumPy 2.4.3, Tokenizers 0.22.2 and Node 24.19. The Python reader runs on CPU. Installing packages may require internet access.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 verify.py
python -B -X utf8 chat.py --demo
python -B -X utf8 chat.py
~~~

In the interactive session, try the following questions on the same facts.

~~~text
Mia: Lance trusts Alice.
Mia: Alice helps Orla.
Mia: Orla lives in Perth.
Find the person helped by the person trusted by Lance. Where does that person live?
Find the person helped by the person trusted by Lance. Why does that person live in that city?
Mia: Orla lives in Hobart.
Find the person helped by the person trusted by Lance. Where does that person live?
Jin: Orla lives in Darwin.
Find the person helped by the person trusted by Lance. Where does that person live?
~~~

Check the write log. The first lookup should finish in Perth. The request for a reason should be declined. The next city query should finish in Hobart and the last should encounter a conflict. Use `/reset` to clear memory and `/quit` to leave. Use `--names Lance Alice Orla --sources Mia Jin` to choose a smaller registry. The interface supports up to twelve one-word names and four sources. The lab and chat limit a query to six reads, one registered start and 80 tokens.

## Evaluation

`verify.py` checks both sets of model hashes, the second panel, archive checksums when present, the standalone browser build, and length-study inputs. It regenerates the questions and runs the final reader on CPU. It verifies plans, word decisions, order, support scores within tolerance and score totals. It also replays all 216 paired positive cases from the two new panels against cellular and exact memory. It checks the saved JavaScript comparison results. Rerun the scorer for a new comparison with Node.

Work in a separate copy. These commands regenerate results, which may change archive checksums. Keep Python assertions enabled.

~~~sh
python -B -X utf8 -m eval.score
python -B -X utf8 -m eval.audit
python -B -X utf8 -m eval.dialogue
python -B -X utf8 -m eval.overlap
python -B -X utf8 -m eval.diagnose
python -B -X utf8 -m unittest discover -s tests
~~~

* [eval.score](eval/score.py) scores both panels, the baseline, deployment, order and gate controls, alternative seeds, prior releases and edited-memory tests. It uses Node for four browser predictions per prompt. The main arrays include the exact inputs, reference plans, decisions, comparisons, writes and traces. Larger regression groups are gzip-compressed JSON Lines.
* [eval.audit](eval/audit.py) tests larger registries with edited, rerouted and missing evidence. It also checks the original 1.3 counts against the archived results.
* [eval.dialogue](eval/dialogue.py) runs direction, source updates and scripted conversation tests.
* [eval.overlap](eval/overlap.py) measures exact wording overlap after normalising names, punctuation and case. It checks the three training streams and whether the new replication repeats a question in the first challenge.

## Inspect the original run

The initial reader had a serious failure on a familiar benchmark. [Its files](round1/) preserve the initial protocol, code differences, browser weights, reports and selected traces. The restoration command below reconstructs the original 100 frozen inputs from those files and the unchanged files in the release. Give it an unused destination outside the experiment.

~~~sh
python -B -X utf8 replay_first.py ../language-nca-1.4-first-replay
cd ../language-nca-1.4-first-replay
python -B -X utf8 freeze.py
python -B -X utf8 -m eval.score
python -B -X utf8 -m eval.audit
~~~

## Retrain or repack

Run these commands from a disposable copy of the **final** study. Training replaces fit summaries and model files. Every recipe has three seeds. CPU training is available with `--device cpu`. The original support classifiers used CUDA, and the comparators used CPU. Fixed seeds do not guarantee identical numerical results on another platform.

~~~sh
python -B -X utf8 train14.py --arms countsNoise mixed --seeds 11
python -B -X utf8 policy14.py
python -B -X utf8 viewer/pack.py
~~~

Omit the training arguments to fit all 27 heads. The original decoder, role model and memory rule are frozen dependencies. The scoring program deliberately checks the selected checkpoints. Retrained files that differ will fail that check. For a new experiment, keep the original seals and reports separately. Move the copied freeze.json and replication-seal.json aside, reinitialise with `python -B -X utf8 freeze.py --initialize`, and bind the copy of the replication manifest to the new freeze.json digest. Label subsequent measurements as replications. Both independent tests are available for inspection now, so further tuning requires a new evaluation set for independent claims.

To package the unchanged release, run these commands from its root.

~~~sh
python -B -X utf8 viewer/pack.py
python -B -X utf8 verify.py
python -B -X utf8 bundle.py
~~~

The ZIP includes SHA256SUMS, the offline viewer, training and evaluation code, checkpoints, study results and selected traces from the first iteration. The packer excludes caches, hidden files, training runs and other archives.
