# Reproducing Language NCA 2.3

## Inference

The base is [Language NCA 2.2 Preview](https://github.com/f2i-com/neuralautomata.com/tree/a1be5112d6c11dfad516b1dd8dc3ef404acc6d60/experiments/language-nca-2.2). The reader uses the graph path. The question order, movement and argument models together have 24,410 parameters. The event head adds 9,528. The four heads contain 33,938 FP32 parameters, or 135,752 bytes of raw weights. There is no remote service. The full 2.2 language checkpoint is unnecessary.

1. Segment the document and build the ordinary graph with mention spans. The earlier argument verifier proposes and checks links. The event module can also create or retype a link using clause-level span checks. Inspect the event timeline and verification records for both decisions.
2. For supported predicates, identify participants, collapse names to N, reduce verb forms, normalise dates and map unfamiliar words to x. A bidirectional GRU receives a classification token and up to 23 structure tokens. It predicts offer, intention, completed, historical, current, negated, conditional or reported. It sees neither the question nor the answer.
3. Inspect scope and time. For example, block promotion of a qualified event to an asserted action. The visible score is the softmax for the original prediction. A guard can change the status without recalibrating that score. A confident prediction can accompany a bad span.
4. Use the question wording, direction, time and conversational focus to select a timeline event or walk the graph. Completed residential moves ordinarily establish a current location. Explicitly distant moves remain historical. A typed desire to visit can participate in a nested question without proving a visit. A compound sentence or a reference to a group can defeat these heuristics.
5. Produce a structured answer, text and evidence. The local XDB adapter in viewer/saved.js reinterprets the same passage and checks identity, revision, claim, eligibility, source and spans on explicit approval. History is separate from passage inference.

The first integration is in viewer/events.js. The second is in routed/events.js and shares the base code and weights. The latter changes English scope checks, temporal cues, entity handling, sentence evidence and question dispatch. The comparison cannot isolate the effect of routing alone. Its packer substitutes that single module and changes display names. Use the standalone file for the revised version. The unbundled viewer/index.html serves the first reader.

## Training and controls

Three runs used the same 61,824 distinct structural sequences. The generator combines grammatical cues with filler tokens, names, dates and common predicate classes. It removes identical training inputs from the generated development split. These sets still share underlying patterns. All runs classified 18,610/18,610 generated development items correctly. The independent passage experiments provide a harder test.

Each run used a 16-dimensional embedding, 24 hidden units in each direction, an eight-way output, 1,500 AdamW steps, 160 examples per batch and a class-weighted cross-entropy loss. The starting learning rate was 0.009 and fell at updates 900 and 1,300. Run 2301 was designated primary before seeing the panels. The two other seeds were 2303 and 2305. No selection on independent scores was used.

| First freeze | Main panel /384 | Stress /128 |
| --- | ---: | ---: |
| 2.2 Preview | 203 | 57 |
| 2.3 seed 2301 | 278 | 76 |
| 2.3 seed 2303 | 277 | 75 |
| 2.3 seed 2305 | 281 | 77 |
| Lexical status with shared checks | 277 | 78 |
| Seed 2301 with status guards disabled | 280 | 67 |

The lexical control keeps the earlier neural heads and substitutes a hand-written decision only for event status. It has no softmax for the low-score check. The guard ablation retains normalisation, role extraction, time selection, evidence checks and graph logic. The isolated probe supplies name spans as strings, uses the shared tokenizer and compares the unguarded status predictions. Its 64 items were independently authored after both freezes. It is exploratory.

## Independent evaluation

Each family has four related passages with four common questions each. Authors had the relation definitions and no access to the implementation or outputs. They are independent AI-generated tests with plaintext labels and procedural separation. The freeze records identify the sources, data and weights used. Those records are local integrity checks, not third-party attestations.

The evaluator runs models in isolated Node processes. Each gets only the passage and question strings. Questions are sequential. Every new passage resets context. Exact accuracy requires an identical action, unordered case-folded values and an identical set of one-based sentence numbers. A missing second answer or extra citation loses the turn. This is a structural score. A correct result does not certify the wording of the generated reply. Older regression panels use their original scoring contract, including subject or relation fields where specified.

For each paired interval, score.py draws the same families with replacement for both systems, preserving all 16 turns within a family. It uses seed 2301 and 10,000 draws. Intervals describe sampling variability over these synthetic families only. The first panel gain over Preview was 19.53 percentage points with a 95% interval of +7.81 to +30.73. Stress gained 14.84 points with an interval of −3.12 to +30.47. Interpret stress cautiously.

The original recordings are in results/comparison.jsonl.gz. The revised comparison in routed/results/comparison.jsonl.gz includes exposed panel and stress diagnostics plus the fresh reserve. Its frozen child process omitted timeline metadata. The separate routed/annotate.cjs pass replays every prediction, checks action, values, evidence, text and reason, then adds the timeline and source spans to routed/results/annotated.jsonl.gz. Only reserve turns appear in the second study.

## Running the checks

Python 3.11 and Node.js 24 were used. Opening the HTML files requires only a browser. To verify the extracted package from its root, run the following.

```sh
python -B verify.py
```

This checks checksums, training and inference freezes, both HTML builds, both interactive studies, the original evaluation labels and scores, 30 test executions across both readers and the renderer, the clause probe, a fresh Routed replay of 704 turns and the two older regression reports. It does not require the earlier repository.

Optional Python packages are listed in requirements.txt. For browser tests install Playwright browsers using the Playwright CLI. The recorded timings come from desktop Windows browsers. Narrow viewports are emulations. A warmed time measures a worker round trip on the opening passage and excludes rendering.

```sh
python -m pip install -r requirements.txt
python -m playwright install chromium firefox webkit
python -B verify.py --torch --browser
```

The CPU reconstruction compares the distributed weights with 263 stored training samples. JavaScript and CUDA agreed on all labels. The largest absolute difference between logits was 0.002476. Double-precision CPU reconstruction and JavaScript agreed within 8 × 10⁻¹⁵.

For all model comparisons, put the sibling language-nca-2.2 tree beside this folder and run its preview.py to generate runs/preview. The archive hash must match. For a new replay of the five older panels, the original 2.0 and 2.1 experiment trees and 2.2 result archives are also required.

```sh
python -B ../language-nca-2.2/preview.py
python -B verify.py --replay
node regression.cjs --preflight
node regression.cjs
node regression.cjs --routed
```

To retrain, use a separate working copy. These commands replace the weights at their original paths. Different hardware or PyTorch builds can change floating-point results. Keep the original freezes and results for comparison. The lock checks intentionally reject changed weights.

```sh
python -B train.py --seed 2301
python -B train.py --seed 2303
python -B train.py --seed 2305
python -B pack.py
python -B routed/pack_routed.py
```

Rebuild the original ZIP from its manifest with `python -B bundle.py`. The archive excludes scratch runs, caches and other archives.
