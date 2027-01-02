# Reproducing Language NCA 2.4

## Open or verify

Open **Language NCA 2.4.html** at the package root. The files in viewer/ preserve the first frozen study. The alternative Precision reader lives in precision/. The main package uses the same five trained heads and two updated JavaScript modules from reader/. The Node adapter for that package is runtime.cjs at the root.

Run these commands from the extracted package. Python 3.11 and Node.js 24 were tested. The default verification uses standard libraries and the included recordings.

```sh
python -B -X utf8 verify.py --test
node tests/replay.cjs runtime.cjs --strict
node --test tests/worker.test.cjs
node main_replay.cjs --verify
```

The verifier checks the manifest, reconstructs all three reader files and two study pages in memory or temporary storage, verifies the assessment protocols and rescores the stored comparisons. It also runs the worker tests, examples, main replay, glossary isolation and time checks. Browser verification requires Playwright with installed engines. No hosted reader or remote inference is required.

```sh
python -m pip install -r requirements.txt
python -m playwright install chromium firefox webkit
python -B -X utf8 verify.py --browser --offline
```

The recorded main build is 668,000 bytes. On Windows desktop, Chromium, Firefox and WebKit completed the user examples plus the full 2.4 browser acceptance suite. Chromium took about 317 ms to open in this run. The worker answered 100 warmed questions after ten warm-ups with a median around 0.05 ms and a p95 of 0.2 ms. Timing excludes UI rendering. Firefox rounds short samples to zero. WebKit used a closed local proxy because offline emulation can prevent local workers from opening. The mobile checks use desktop emulation. Memory figures include process overhead. See results/main-*.json.

## Training and data

The baseline is [2.3 Routed](https://github.com/f2i-com/neuralautomata.com/tree/4924ba6209a53fc8c2d9c82dc6765c352b886230/experiments/language-nca-2.3), built from the local 8aa005e research commit. The [2.2 Preview baseline](https://github.com/f2i-com/neuralautomata.com/tree/a1be5112d6c11dfad516b1dd8dc3ef404acc6d60/experiments/language-nca-2.2) is pinned by its Preview manifest. Mini and Preview without its verifier are diagnostic controls in results/baseline.json.gz. Full supplies the separate matched memory checkpoint. No base language checkpoint was retrained.

The new scope and direction network uses signed character n-grams of lengths two through four, token features, 512 bins, a 32-unit tanh layer and separate nine-way status and two-way direction outputs. Entity names become @. Word order is available to the parser, but the neural features are pooled. This limits discrimination of nested and reordered clauses. The 16,779 new parameters bring the total to 50,717 FP32 values or 202,868 raw bytes. The three seeds used 7,395 generated structures, 900 updates, batch size 160, AdamW and identical presentation budgets. The development split has 1,288 distinct structures with changed context. It shares predicate families. Its score is an optimisation diagnostic. The threshold search tries 0.50 to 0.99 for 99.5% status precision, falling back to 0.99. This is not a calibrated truth probability.

Seed 11 was fixed as primary. Its development scope and direction totals were 1,008 and 1,216 respectively. Seeds 23 and 47 reached 1,050 and 1,007 on scope and 1,245 and 1,260 on direction. Browser arithmetic and recorded training logits are compared for every seed. To retrain, work in a scratch copy because the commands replace distributed weights and measurements. The stored freezes deliberately reject changed inputs.

```sh
python -B -X utf8 fit.py --seeds 11 23 47
python -B pack.py
python -B precision/pack_precision.py
python -B build.py
```

The main release uses the same weights as the original 2.4. No additional training was run to repair dates, names or conjunctions.

## What the comparisons mean

The independent panel and stress set were written by an AI agent that had no access to the implementation. Each group contains four related passages and four repeated questions. The separate challenge was written by another agent. These are procedural holdouts stored in plaintext. The tests are not independent human judgments. The two freezes record inference hashes and the original scoring contract. A new passage resets dialogue. Models receive only passage and question strings. The first 2.4 and later main package reached identical exact totals on these language sets. Later edits are diagnostics on exposed data.

An exact turn requires the correct action, the complete unordered set of values and matching unique one-based evidence sentences. More than one fact can cite the same sentence. Scores are computed on structured decisions. They do not establish fluent wording or semantic equivalence of every acceptable proof. Scores for action and values alone are stored separately. Each paired interval resamples whole 16-turn families 10,000 times, reporting the 2.5th and 97.5th percentiles. The intervals describe these constructed sets.

The lexical policy keeps the inherited neural models and replaces the new event decision with explicit scope logic. The learned policy shares mention extraction and uses the model’s status and direction. Its single status output cannot encode two independent labels for reporting and actual completion together. The combined policy retains explicit scope and uses high-scoring predictions for limited veto and interpretation. All three combined seeds returned 367 main and 82 stress exact turns. Learned-only scores were 277/76, 277/75 and 277/76 across the two sets. These results support structured roles and source filtering. An advantage for the added neural head remains unproven.

The 24 operator contrasts are constructed diagnostics, including familiar and less familiar wording. No claim of completely unseen linguistic families is made. Companion recordings in results/operators.jsonl.gz contain marked tokens, candidate rankings and new predictions. Equal-coverage figures are expected correct positives under uniform downsampling. They are separate from the exact full-turn counts. Session teaching is an explicitly confirmed, editable lookup with two argument slots. No weights change. The graph and cellular comparison uses known plans and keys, independent of question parsing. The graph is favoured by unique-key construction. See the experiment-specific reports in time/, memory/ and glossary/.

## Full replay from the research tree

Fresh cross-version execution needs the sibling 2.3 tree, the 2.2 viewer with model.bin and kernels.wasm, and its generated runs/preview directory. The public 2.2 preview.py creates the latter. Recordings plus their score checks are portable. New inference on the sibling versions requires these assets.

```sh
python -B ../language-nca-2.2/preview.py
node baseline.cjs
node evaluate.cjs --verify
node precision/evaluate.cjs --verify
node regression.cjs --replay
node memory/run.cjs
python -B -X utf8 verify.py --replay
```

For the individual experiments use `node demos.cjs --verify`, `node time/run.cjs --replay`, `node operators.cjs --verify`, `node glossary/run.cjs --verify` and `node memory/verify.cjs`. Use `python -B study.py` and `python -B precision/study.py` to regenerate the explorers. Run `python -B bundle.py` to rebuild the ZIP from its manifest. No external regression kit is needed for the included checks.
