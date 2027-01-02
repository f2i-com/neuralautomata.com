# Personal lessons in Language NCA 2.8

**Does a one-word change matter?** The frozen 2.7 reader proposed celebration for “The copper kettle leaks” after a single singing lesson. Its similarity score was 0.704003. For “The copper kettle broke” the proposal was also celebration (0.710918), but the general distress rule took precedence and the reply expressed empathy. These are two different measurements.

In 2.8 the first lesson still applies to “The copper kettle is singing”. A leak receives an ordinary acknowledgement. After teaching the leak as empathy, “is leaking” selects the second lesson, “is singing” keeps the first and “is boiling” uses neither. [The worker replay](sequence.json) uses the same personal weights across additions. All 36 assertions on use or rejection passed over two approvals, a correction, undo, simulated restart and scoped deletion followed by another restart. We used an in-memory store to simulate reopen. The related [controller traces](results.json) also contain the 2.7 scores.

## What changed

The default adds an ordered wording check after the existing online classifier. It tests inflections and a short list of variants, keeps the participants and the intervening words in order, rejects changed speakers, reported or uncertain wording and ambiguous matches between different actions. Exact recovery stays in the application ledger. Each candidate exposes an approval ID and Dice similarity on sets of normalized words. The two candidates are ranked by exact match, then compatibility, then Dice. Their similarity difference is descriptive and can be negative when the compatible candidate outranks a higher-overlap incompatible one. The original readout, decision margin, veto, rescue by wording, selected source and actual text are separate fields. An ordered match can supply the stored action even when the weights miss it. This is a symbolic rescue.

This is a small English grammar. Its suffix rules can conflate different words. An unseen construction, a change of voice or even a valid inflection can block the lesson. Previously taught exact cues retain the earlier review boundary. The personal adapter can propose only five social actions.

## Results after the controller

A positive counts only if the lesson actually guided the response and selected the target action. A negative counts when a personal lesson remained unused. The kit and held-out labels do not specify the correct generic response on negatives. We therefore also record the final action match on positives regardless of the source. Neither measure judges the quality of the wording.

| Panel | 2.7 use or rejection | 2.8 use or rejection | False use, 2.7 → 2.8 | Final action on positives, 2.7 → 2.8 |
| --- | ---: | ---: | ---: | ---: |
| Visible kit | 26/42 | 30/42 | 5 → 0 of 18 | 20 → 19 of 24 |
| Separately authored | 19/36 | 22/36 | 4 → 0 of 12 | 15 → 14 of 24 |
| Controlled, one lesson | 94/135 | 117/135 | 24 → 0 of 90 | 33 → 32 of 45 |
| Same families, names changed | 95/135 | 117/135 | 23 → 0 of 90 | 33 → 32 of 45 |

The gain comes from withholding unsupported reactions. The revised system **lost one final positive match on each panel**. In the kit, six supported decisions about a missing parcel or successful build were pre-empted by the general policy. Near lesson use improved from 7/12 to 8/12. Both previously successful distant uses disappeared (2/6 to 0/6). The public lesson checks count the raw proposal and final use separately.

On the separately authored panel, the default used the lesson for 10/12 near phrases (previously 11), and for 0/12 distant phrases in both versions. The 2.8 default improved four families and lost one. The estimated change of +8.3 percentage points has a wide paired 95% percentile interval from −2.8 to +19.4 points (2,000 family resamples, seed 11). For example, “The late ferry has departed” stopped eliciting an arrival greeting, but “The beehive has fallen over” lost the intended empathy. The 12 families were written by another coding agent before inspecting the trained variant. These examples have no independent human review. Small counts and single-author effects limit the inference.

The controlled test has 15 hand-authored topics and nine probes per topic. Thirteen use a new actor and two reverse an explicit transaction. An identifier swap repeats each family without changing the intended action. The same probes follow the first one, three or five teaching examples from each concept. The default scored **117/135 at all six settings**. No distant lesson transferred in any of them. The system used a personal action on 27/135 turns in the original single-example panel. On low-overlap examples both applications scored 15/29, with most credit coming from correctly withholding an action.

A [supplementary role check](roles.json) covers ten two-participant predicates. Each has a passive equivalent, reversed roles, a changed action, negation, a hypothetical, quotation, new actor, mild paraphrase, original and distractor. Teach one direction alone or teach its reverse too with a different response. The default scored 90/100 in each condition compared with 73 and 79 for 2.7. Both versions handled the ten reversed directions in each condition. **Both missed all ten equivalent passive restatements.** This diagnostic was authored after inspecting the main results.

## Experimental sentence encoder

The model shares the frozen 2.7 token features derived from sentence-transformers/all-MiniLM-L6-v2. It receives four normalized 128-dimensional vectors (sentence, first content word, interior words and final content word) plus eight speaker and scope indicators. A shared 520 → 36 projection with tanh is trained with five-way social action cross-entropy on each anchor and its two positive examples. All six matched negatives enter the pair loss. The pair term averages softplus penalties for positive cosine below 0.6 and negative cosine above 0.6, with slope 10. Inference uses the closest approved example in the learned space. The temporary classification head is discarded. A hybrid additionally checks scope and participant order.

Synthetic training uses 25 event families and ten name assignments per event. Five different events with six name assignments each form validation. The natural transfer panel is held outside those partitions. The examples were split by event and object before expanding names. Some grammatical forms recur and synthetic wording can be awkward. Exact cross-split duplication is checked. The test quantity is family-level transfer in this controlled setting. English fluency and learning a new language from scratch were not measured.

We used AdamW for 35 epochs, batches of 50 families, a learning rate of 0.008 and decay of 0.003. For seeds 11, 23 and 47, fit classification alone and pair multipliers 0.25 and 1. Each validation probe appears with one teaching example and again with an unrelated competing lesson. Tune the cutoff between −0.2 and 1 in steps of 0.02 and test margins 0, 0.02, 0.05, 0.1, 0.2, 0.3 and 0.4. Validation utility is true positives minus four times mistakes that activate an action. The winning pair multiplier across seeds was 0.25. The prespecified browser seed (11) uses a 0.98 threshold and zero extra margin. The lexical and unchanged 2.7 feature controls also selected 0.98. [Validation and file hashes](fit-report.json) include all fitted values.

| Single approved lesson | Kit, correct of 42 | Separate panel, correct of 36 | Controlled, correct of 135 | Renamed, correct of 135 |
| --- | ---: | ---: | ---: | ---: |
| Literal match | 24 | 12 | 105 | 105 |
| Hashed lexical features | 24 | 13 | 105 | 106 |
| Unmodified feature cosine, tuned cutoff | 28 | 22 | 119 | 119 |
| 2.7 checked adapter | 31 | 20 | 94 | 95 |
| Classification only, seed 11 | 33 | 22 | 111 | 111 |
| Classification and pairs, seed 11 | 31 | 22 | 118 | 119 |
| With additional scope checks | 31 | 22 | 119 | 120 |
| 2.8 ordered wording proposal | 36 | 23 | 119 | 119 |

The unchecked single-class online head is forced to choose the only lesson action, activating on every negative. The thresholds above apply to the alternative models only. The two 2.7 and 2.8 application rows in the preceding section include the controller and any exact-history recovery. Raw predictions and protected outputs are both available in [per-probe traces](traces.jsonl).

### Threshold trade-off

These descriptive points pool the two name variants of the 15 controlled topics and omit literal repeats. There are 60 positives and 180 negatives. Thresholds are swept for analysis only.

| Matched positive recall | Lexical false uses | Frozen feature false uses | Classification false uses | Pair model false uses |
| --- | ---: | ---: | ---: | ---: |
| 25% | 0 | 0 | 0 | 0 |
| 50% | 32 | 11 | 3 | 1 |
| 75% | 168 | 150 | 95 | 125 |
| 90% | 176 | 150 | 124 | 163 |

The apparent ranking reverses when higher recall is required. A stronger conclusion would also require consistency across seeds. On the original one-shot controlled panel the pair model produced 2, 6 and 12 false activations, respectively. All three seeds scored zero on distant paraphrases at their validation settings. The learned alternative **remains experimental**. It failed the [predeclared transfer criterion](PROTOCOL.md). No evidence here favors a cellular mechanism over simpler retrieval.

### Cost and replay

Nine CPU fits and feature preparation took 5.46 seconds in the recorded run with two PyTorch threads. The optional projection adds 194,814 bytes to the browser worker, reusing the existing 2.7 vectors. With five reviewed examples on a Ryzen 9 9950X3D, Node 24.19.0, the additional wording check took 0.009 ms median and 0.016 ms p95. The experimental encoder took 0.522 and 0.655 ms. A full default response took 0.123 and 0.210 ms. These are warmed synchronous calls (120 warm-ups, 1,000 timed probes), excluding persistence, model loading and UI rendering. [Recorded timings](latency.json) are descriptive and vary by machine. No mobile hardware was measured.

From the 2.8 experiment root, run the following offline checks with Node 24.

```sh
node contrast/calibrate.cjs --verify
node contrast/guards.cjs
node contrast/sequence.cjs --verify
node contrast/roles.cjs --verify
node contrast/run.cjs --verify
node kit28/learning/score.cjs contrast/predictions.json
```

The engine receives only each message and its approved phrase-action pairs. Each input has fresh conversational state. Frozen and current runtimes execute in separate processes. [Results](results.json) split by topic, band and lexical overlap (Dice below 0.34, from 0.34 to below 0.67, or at least 0.67). [Curves](curves.json) retain every empirical operating point. The independent test file, evaluator and model hashes were pinned before test scoring in [lock.json](lock.json). The global experiment manifest separately covers the assembled app.

For a fresh CPU fit, run `python -B contrast/refit.py` with PyTorch 2.11.0 and NumPy 2.4.3. The wrapper uses a temporary directory and checks every projection and split against the recorded hashes. Bitwise results may differ across devices or libraries. Use `node contrast/time.cjs` to replace local timings. Neither training nor access to a model service is needed for the browser application.
