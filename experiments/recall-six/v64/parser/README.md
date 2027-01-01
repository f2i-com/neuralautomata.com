# Recall 6.4 local reader

The parser proposes a reading of one clause at a time. It has 15,171 parameters of its own. A predicted action can inform conversation routing. The parser has no API to persist a fact. Review, approval, evidence retrieval and reply checking are separate steps.

## Reproduce the reader checks

Run from the repository root with Node 22.12+ and Python 3.11. Use a new output folder each time. This scores the bundled model without PyTorch or writer weights.

```powershell
$p = 'experiments/recall-six/v64/parser'
node "$p/../baseline-entities.mjs"
node "$p/../entity-test.mjs"
node "$p/test.mjs"
python -B "$p/fixtures.py" --out checks/64/reader-copy
node "$p/evaluate.mjs" checks/64/reader-copy
```

The last two commands regenerate the three fictional splits, check their hashes, then create `parser-rows.jsonl` and `parser-summary.json`. The summary includes per-head confusion counts, exact-frame counts, slot counts, coverage and erroneous current claims. The rows identify the original generated example by zero-based index. Fixture replay matched both original guarded output files byte for byte.

To fit a separate model, use the following commands. The measured full run used Python 3.11.6, PyTorch 2.11.0+cu128, float32 and CUDA device 1. CPU is also supported. Different training environments can yield different weights. The evaluator checks that the disk model and in-app model have the same digest before comparing arms.

```powershell
python -B "$p/train.py" --seed 6401 --device cuda:1 --out checks/64/parser-fit
node "$p/test.mjs" checks/64/parser-fit
```

Add `--resume` to the same training call to reload the epoch checkpoint, optimiser and RNG states. Use `--smoke --device cpu` in a separate folder for a two-epoch wiring test. Resuming the completed smoke run reproduced the same export hash. Training files and test fixtures stay out of the player.

## Where the 6.3 boundary failed

The comparison fixture opens separate workspaces for proposals and questions. It supplies a neutral “Okay.” reply. It uses a diagnostic draft solely to exercise the checker. A pending review in the same workspace would block Combined retrieval independently of the bug.

* In 6.3, “Where does Will live?” yields an empty anchor. The direct name filter rejects *will* anywhere in the name. “And Will?” after a question about Bill carries the city relation and can produce a Will anchor, then fails because the evidence is missing.
* The 6.3 statement filter treats *will* anywhere as a future marker and keeps only reported claims through that branch. The 6.2 name filter also rejects Will. The earlier prose filter blocks both *will* and *may*. May survives the name filter and loses the city during statement extraction.
* The 6.4 reader finds a grammatical slot before validating the name. It distinguishes the speaker key from a named person, preserves original spans and applies tense and uncertainty checks outside the subject. “Will will move” retains the second modal. Shared names can trigger clarification. “Bill” never becomes “Will” through approximate matching.

The tests cover reversed order, swapped cities, follow-ups, partial approvals, correct and rejected updates, forgotten cells, stale snapshots, a failed save, damaged copies and refilling a fresh chat. The workspace schema is `recall-six-four/1`. Review in a fresh chat starts with no pending fact.

## Fit and export

`data.py` samples fictional clauses from a twenty-row schedule. Four rows each cover statements, questions, social turns and modality or negation controls. One each covers transfers, follow-ups or pronouns, refusals and miscellaneous language. Name pools and profile wording families are split before sampling. Short safety controls and other scaffolding repeat. There are 52,000 training rows, 3,000 development rows and 3,000 test rows with 33,698, 2,110 and 2,112 distinct strings respectively. Of 3,000 test rows, 374 match training or development text under case, apostrophe, Unicode and whitespace normalisation. None of the 1,200 direct profile tests overlap under this check. Synthetic substitutions can produce awkward grammar.

The encoder joins a 16-dimensional word embedding, a five-dimensional suffix embedding and three shape features. Two width-32 ReLU layers mix adjacent triples of tokens with masked zero padding. A tagger labels person, cue, value, time, actor, object, recipient, cause or outside. Six heads use temporal max pooling to classify request, field, polarity, modality, correction and conversational action. Clauses over 48 tokens abstain. The runtime copies literal spans with JavaScript UTF-16 offsets before normalising identities.

The objective sums the six classification cross-entropies and three times the unpadded slot loss. AdamW used weight decay 0.005, batch size 256, word dropout 0.055, gradient norm cap 2 and learning rates of 0.005 over eight epochs then 0.0015 over four. The lowest development loss was at epoch 6. Confidence is the minimum top-class probability over all tokens and heads. Nine development thresholds competed on correct accepts minus three times wrong accepts, with stricter thresholds winning ties. The selected 0.95 accepted 1,563 development rows with 1,439 exact frames.

`reader.json` embeds weights, vocabulary and labels in version `recall64-frame/1`. It occupies 309,338 bytes. Its SHA-256 is `3b0954a946f44babdf4b631e642effb37630d1905f0aa10d277d49c9e7485583`. `reference.json` contains losses per task, the threshold grid, metadata and CPU reference vectors. JS matched token IDs, UTF-16 offsets and decisions on all 71 vectors, including emoji and combining marks. The maximum absolute difference across 7,229 scores was 0.000001244 rounded up. Version, shape and parameter-count failures activate a labelled rule fallback. The bundled asset is a required build input.

## Experimental results

The raw neural frame requires all six classes and every span to match. This yielded 1,661/3,000 exact frames, including 1,287/2,626 among rows without text overlap. Person, actor and recipient span F1 was 0.877. At the selected threshold it attempted 1,281/3,000 rows (42.7%) with 1,130 correct (88.2% of attempts). A high confidence score can still accompany a wrong span.

For a common comparison across readers we score only direct current profile statements and questions. Exact requires the correct request, field, subject, value, correction flag and person offset. The evaluator reconstructs the first matching person span from the projected subject because the old reader exposes no offsets for queries. This penalises some self-references. In “Would you mind reminding me what kind of pet I have?” the first “me” and later “I” denote the same speaker. The scorer chooses “me” and the gold label chooses “I”. The combined score without the offset requirement is 328/1,200.

| Profile path | Exact / 1,200 | Attempts | Abstained | Person span F1 | False present / 1,719 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 6.3 | 193 | 194 | 1,006 | 0.278 | 60 |
| 6.4 rules only | 201 | 230 | 970 | 0.283 | 0 |
| Learned proposals with validation | 143 | 177 | 1,023 | 0.219 | 0 |
| Combined | 313 | 366 | 834 | 0.405 | 0 |

The 1,719 controls exclude 81 pronoun questions requiring conversational context. False present counts a current profile proposal on any control, before approval. The first run exposed 39 false positives for both 6.4 rules and Combined. “Amy doesn’t live in Tokyo!” was parsed with “Amy doesn’t” as the subject. The final guard checks negative auxiliaries over the entire clause. The zero counts are a post-fix replay of the same cases. Further independent tests are needed. The parser weights and threshold did not change.

Error audit examples use zero-based test rows. Row 7 tags “can Blair” as a person with confidence 0.956. Row 61 gives “Ryan regularly” as the subject of a saxophone claim through grammar. Row 41 labels “local” as the value in “Blair is a local in Toronto.” The guard declines this claim, missing the city. Across all combined attempts 53 fail exact matching, including 32 statement proposals. The 6.3 path accepts fewer examples and is more precise on the ones it attempts. Keep explicit review enabled. These measurements cover clause interpretation and do not establish general conversation ability or raw writer accuracy.
