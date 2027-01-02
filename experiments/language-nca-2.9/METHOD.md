# How Language NCA 2.9 compares meanings

## Task

A person approves a response action for one phrase. The system sees a new utterance and decides whether that personal action should be reused. This is a narrow test of conversational transfer. It does not test arbitrary truth conditions, response fluency or a change to the cellular reader. A generic reply may sound right without the controller ever using the lesson.

## Representation and training

* A frozen six-layer MiniLM encoder runs in a local worker. The [model notice](NOTICE-2.9) identifies the original checkpoint. The new weights file occupies 30,860,243 bytes. The complete standalone app is about 40 MB. The 64-position limit includes two special tokens. Overlong inputs are declined by the semantic route. WordPiece support is limited, especially outside English.
* [Eight reference probes](meaning/reference.json) compare JavaScript tokenisation and quantised mean-pooled embeddings with the original local PyTorch checkpoint. Token IDs agreed and cosine similarity exceeded 0.9994 for each. On one Node 24 CPU run, the first probe took 118 ms and the remaining seven took 43–94 ms each. These are individual encodings. A cold comparison with several lessons may take much longer. Only the current profile, workspace and session scope share an in-memory cache.
* The [pair features](chat/pair.js) cover sentence cosine, word overlap, bidirectional token alignments, unmatched static vectors, length, participant agreement and lexical contrasts. Three 18 → 12 → 1 networks with tanh hidden layers and sigmoid outputs average their scores. Together they have 723 fitted parameters. Both scores and rejection checks incorporate engineering choices. A large score alone cannot establish equivalence.
* [Training](meaning/train.py) uses full-batch AdamW, seeds 11, 23 and 47, and binary cross-entropy. Four mixtures and three durations were compared. The selected 80-epoch fit used 64 conversational families and 32 short cues, each with two positive and four negative pairs. Alternative runs included archived name-based examples. No action labels or family IDs enter the classifier.
* The 168 validation pairs span 28 other families. For each candidate, scan thresholds in 0.01 steps above or equal to 0.20 and maximise positives subject to zero false positives, preferring distant matches on ties. The guarded winner recovered 13/56 with 0/112 false positives at 0.54. The same network without guards selected 0.89. [All curves and comparisons](meaning/fit.json) are included. This constraint is for new matches on validation only. It offers no guarantee in conversation.

## Inference and personal examples

[The matcher](chat/meaning.js) preserves direct lesson recall. It can compare up to 12 recent active lessons plus the existing wording candidate. Checks look for changed speakers, numbers, polarity, questions, instructions and other scope changes. They are incomplete. Close competing matches within 0.09 are withheld. [The worker](chat/worker.js) passes a suggested action to the conversation controller. Personal responses can lose priority to facts, explicit requests or conversation rules.

Each lesson can have up to six explicitly reviewed examples. Positive examples can extend its reach. A sufficiently close rejected example can block a suggestion. Exact reviewed wording takes priority within that lesson after scope checks. Review changes stored examples, leaving MiniLM, the comparison networks and the cellular rule fixed. The older online response adapter remains separate. Local browser storage can be temporary and the feature switches off on reload.

## Reserved evaluation

See the [protocol](PROTOCOL.md), [frozen hashes](eval/lock.json), [test families](eval/holdout.json), [decision traces](results/study.json) and [interactive study](study.html). An independent drafting agent created the synthetic set without looking at the repository. The data hash, model, decision code and scorer were fixed before opening the held-out comparison. These are constructed examples, with no human population or pretraining overlap guarantee.

Each of 40 families has a near and distant paraphrase, opposite or changed event, unsupported context and unrelated message. Eight families represent each of five response actions. Each trial starts with empty dialogue. The 2.8 baseline runs in a separate process using the earlier affected modules under frozen/ and unchanged shared files. With eight competing lessons, a positive requires the correct source. Any personal match is a false positive on a negative message.

| Route | Near /40 | Distant /40 | False matches /120 |
| --- | ---: | ---: | ---: |
| Exact normalised cue | 0 | 0 | 0 |
| Frozen 2.8 personal use | 1 | 0 | 0 |
| Lexical overlap alone | 0 | 0 | 0 |
| Contextual cosine alone | 0 | 0 | 0 |
| Pair classifier at 0.89 | 9 | 17 | 1 |
| Pair classifier with checks at 0.54 | 9 | 13 | 4 |
| Full 2.9 personal use | 7 | 9 | 2 |
| Full 2.9 with eight lessons | 7 | 9 | 2 |

The lexical and cosine controls effectively abstained at the strict validation thresholds of 1.01 and 1.00. The raw and guarded classifier use different thresholds, so the table does not isolate the effect of checks. The final controller withheld six valid suggestions and two invalid ones compared with the 2.9 proposal stage. With eight lessons there was also one wrong-source choice on a positive message that the single-lesson run missed. Equal aggregate counts can hide different errors.

Accuracy with withholding rose from 60.5% to 67.0%. A paired bootstrap across families gives a 95% interval of +3.5 to +10.5 percentage points for the change (2,000 draws, seed 29). Sixty percent of messages require withholding. On the older development panel, distant personal use rose from 0/12 to 4/12. No experiment here isolates an advantage for cellular storage.

## Follow-up probes

[Transfer across examples](results/transfer.json) uses a separate set of 16 lessons with a distinct test paraphrase and a foil per lesson. The live worker sees one, three or five offered positive wordings including the anchor. The scope check accepted 16/16, 35/48 and 52/80 respectively. Proposals on valid probes were 9, 9 and 10. Actual uses stayed at 8/16. False uses rose from 2 to 3 to 5 out of 16. Every rejection is logged. Adding more similar examples can broaden a lesson too much.

[Feedback replay](tests/semantic.cjs) takes the two known errors after evaluation. Rejecting their wording suppressed both through restart while preserving exact recall. Removing the rejections restored the errors. This verifies reversibility for known phrases. Generalising a correction to new wording needs another reserved evaluation.

## Rebuilding

See [the quick start](README.md). Optional retraining uses the versions in requirements.txt. Run the following from this folder with the supplied weights. The feature rebuild regenerates meaning/pairs.json. Use a scratch copy when experimenting, as verification checks the saved hashes.

```sh
node meaning/embed.cjs meaning/train meaning/validation meaning/social meaning/source
node meaning/features.cjs
python -B meaning/train.py --verify
python -B -X utf8 verify.py --models
```

The original encoder can be repacked with `python -B meaning/export.py PATH_TO_LOCAL_SNAPSHOT` from the indicated local safetensors snapshot. The app needs no model download. To rerun browser tests with Playwright and installed Chromium, Firefox and WebKit, run `python -B chat/test_browser.py` and `python -B tests/browser.py`. They rewrite reports for the installed engines. The bundled reports describe this build. Use `python -B chat/pack.py` to assemble Chat and `python -B study.py` to rebuild the study.
