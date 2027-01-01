# Run Language NCA 1.5

Open [Language NCA 1.5.html](viewer/Language%20NCA%201.5.html) directly in a current browser. It includes scripts, weights, fonts and the cellular rule. The [lab guide](viewer/README.md) explains the controls and browser checks. Choose **Mixed clauses**, compare the two wordings and select **Order** to inspect the learned comparisons. The evidence can be changed independently of the model.

## Local questions and updates

Run commands in the experiment folder. The tested environment used Python 3.11.6, PyTorch 2.11.0, NumPy 2.4.3, Tokenizers 0.22.2 and Node 24.19. Installing dependencies may require network access. Inference runs on CPU.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 verify.py
python -B -X utf8 chat.py --demo
python -B -X utf8 chat.py
~~~

Try the following conversation.

~~~text
Mia: Lance trusts Alice.
Mia: Alice helps Orla.
Mia: Orla lives in Perth.
Start with Lance. Find the person helped by the one he trusts. Where does that person live?
Which city was home to the person helped by the one Lance trusts in 2012?
Mia: Orla lives in Hobart.
Start with Lance. Find the person helped by the one he trusts. Where does that person live?
Jin: Orla lives in Darwin.
Start with Lance. Find the person helped by the one he trusts. Where does that person live?
~~~

Inspect the statements as they are interpreted. The responses should give Perth, decline the historical request, give Hobart after Mia's edit and report conflicting sources after Jin's statement. Use `/reset` to clear the grid and `/quit` to exit. Select up to 12 single-word names and four sources with `--names Lance Alice Orla --sources Mia Jin`. A normal question needs one starting name and at most six reads and 80 tokens. The dialogue wrapper handles a few pronouns, follow-ups and corrections with explicit rules. Names followed by punctuation now take priority over older dialogue focus.

## Verify and regenerate the study

The offline verifier checks file hashes, the frozen study, the browser build and input digests for the length and date experiments. It regenerates all 5,136 questions and checks both readers' saved decisions and plans on CPU. It also replays the 120 original and edited worlds on the grid and the exact store, checks the reported totals and runs the unit tests. The saved cross-language comparison is checked here. Run the scorer to replay JavaScript with Node.

Use a separate working copy for these commands because they write result files. Keep assertions enabled.

~~~sh
python -B -X utf8 -m eval.score
python -B -X utf8 -m eval.diagnose
python -B -X utf8 -m eval.overlap
python -B -X utf8 -m eval.audit
python -B -X utf8 -m eval.dialogue
python -B -X utf8 -m eval.date_probe
python -B -X utf8 -m unittest discover -s tests
~~~

* [score](eval/score.py) runs the baseline and selected reader, controls and extra seeds. It compares five plans per question in Python and JavaScript. The [main report](results/scores.json) includes joint path scores, the two paraphrase outcomes per pair and both direct and system declines. Detailed results are JSON arrays or gzip-compressed JSON Lines.
* [diagnose](eval/diagnose.py) swaps the predicted noun markers while keeping operations fixed. [overlap](eval/overlap.py) regenerates the supervised streams and measures normalised wording matches.
* [audit](eval/audit.py) verifies the archived 1.4 results, reproduces earlier worlds and compares larger registries through 48 reads. [dialogue](eval/dialogue.py) checks direction, evidence updates and scripted queries. [date_probe](eval/date_probe.py) runs the independent date diagnostic.
* [dev15](eval/dev15.py) replays older published panels for model selection. It does not open the new challenge.

## Retraining

Use a disposable copy. Training replaces the fit summaries and checkpoints. Both scripts accept `--device cpu` and `--seeds 11`. The default trains both controls and both new heads across seeds 11, 23 and 47. The original fits used CUDA. The frozen decoder, parent heads and comparator are included, with no external corpus required.

~~~sh
python -B -X utf8 roles15.py
python -B -X utf8 gate15.py
python -B -X utf8 reader15.py
python -B -X utf8 viewer/pack.py
~~~

Numerical differences across platforms can change the weights. A changed copy will fail the original freeze checks. For a separate replication archive the original reports, move the copied freeze.json and SHA256SUMS aside if present, and run `python -B -X utf8 freeze.py --initialize`. Keep that new manifest separate. These test questions are now visible. Further tuning on them needs a fresh evaluation set for independent claims.

## Repack the unchanged release

~~~sh
python -B -X utf8 viewer/pack.py
python -B -X utf8 verify.py
python -B -X utf8 bundle.py
~~~

The ZIP contains SHA256SUMS, the study and the standalone browser file. The packer excludes caches, training runs, hidden files and previous archives.
