# What changes when the reader learns?

## Identity and evidence

The 2.5 passage reader remains available inside the worker. The 2.6 layer builds a character index from chapters visible at the time of a question. Each book, revision, cutoff and reading mode has its own scope. Full names, titles, short forms and textually established nicknames can point to one person. A shared surname can have multiple candidates. Sentence offsets use UTF-16 units in the source. The inspector can open the original excerpts, including links needed to connect an alias to a fact.

The first reader cleared narrative focus at every chapter boundary. It also supported a follow-up about a person returned by the previous answer. The local reader now allows one adjacent, unopposed subject across a heading, including a short intervening sentence. Scene changes, multiple people, proximity, explicit dialogue cues and title heuristics affect the link. A title can be misleading and the system cannot reliably infer gender, scene continuity or speaker identity from arbitrary prose. It does not use a name-to-gender table.

The learned selector has 22 input features, 24 hidden units and three outputs for unresolved, ambiguous or linked. A generator assigns labels from explicit discourse rules. The three seeds each trained on 1,862 feature combinations. The 466 development combinations test imitation. The policy includes hard vetoes and a 0.8 score threshold. Names, textual evidence, event extraction and question execution remain largely deterministic.

### Locked comparison

The [test design](independent/NOTES.md) uses 20 families of four variants on the main set, and eight such families on stress. Four ordered questions per variant give 320 and 128 turns. The synthetic panels were authored separately from the reader. Inference receives only story text, questions and chapter limits. The older 60 exposed turns are development checks. Non-answers require empty proof. The scorer compares normalized sets of sentence strings, so an additional relevant citation can lose exact credit. The runner separately checks quote offsets against the edition.

The primary model used seed 11. All three seeds tied the rule control. Compared with 2.5 it gained 198 and lost eight exact answers on the main panel, a 59.38 percentage point improvement. The 95% family bootstrap interval was 41.88 to 75 points. On stress it gained 40 and lost three, a 28.91 point gain with an interval of 13.28 to 42.19. The small numbers of independent families limit precision. See [all metrics](results/summary.json) and [full traces](results/comparison.jsonl.gz).

On the main set, nicknames scored 48/48, titles 36/36, pronouns 20/40 and chains 16/52. On stress the corresponding results were 5/12, 4/20, 4/16 and 6/32. The simplest reading of the results is that explicitly tracking identities helps. There is no evidence here for an additional advantage from learning the selector.

The [initial lock](results/initial-lock.json) and [corrected lock](results/freeze.json) record a runtime fix for a secondary seed option reaching the inherited passage loader. The original inference file is in [results/frozen](results/frozen/identity.js). Running replicate.py reconstructs this version in a temporary directory and verifies the hashes before replay.

### Development after unsealing

The initial model sometimes followed the wrong end of a relationship, treated a birthplace as a residence, or answered about the named anchor instead of another person sharing their city. The [first revision](results/first-revision.json) added local continuity across headings, separated birth from residence and revised joins and inverse lookups. It scored 243/320 and 57/128 on reused data. It also scored 4/12 on separately authored [new short stories](tests/continuity.json), measured by action and values only.

The [current revision](results/revised.json) added a distinct birth lookup, explicit parent and child relations, an additional sentence of context, and corrections to shared-city and inverse questions. Replaying the now-visible 12 stories scored 11/12. “Where does Marsh live?” correctly asks for clarification and names both candidates in the text. The structured values field is empty, while that fixture expects both names there. We retained the discrepancy. The two replays are debugging results. Additional cited sentences and abstentions account for the remaining exact misses on the reused main and stress sets. A new blind comparison is needed.

The separate [legacy suites](tests/legacy/README.md) retained 38/38, 29/29 and 26/26 passage checks. The trust fallback was already present. In [two novels](tests/novels.json), all ten planted probes, 16 guided questions and three guided dialogue turns passed. The 18 exploratory natural prompts measure retention against 2.5. Thirteen kept the previous action and values. Five changed from unknown to a clarification. The guided Austen path has hand-authored patterns and cannot establish general novel comprehension.

## Conversation

The visible 12 dialogue pairs from the supplied kit exercise different histories ending in identical messages. The controller checks context, proposed memories, speaker, constraints and active goals. It constructs a response plan before wording. The [writer report](chat/writer.md) separates the fixed template, retrieval and conditional learned writer. The learned decoder can frame an immutable supported clause. A validator can discard a draft. Automated wording and structure checks cannot judge naturalness, empathy or humour.

Four neural policies trained on 10,000 synthetic dialogues with 4–20 turns, a separate 480-example development split, two epochs and three seeds. The policies see signed hashed words and six additional inputs per turn. Three inputs are fixed at 0.5. Long histories retain the first turn and latest 15. This explicitly preserves the initial request. The GRU has 14,339 parameters. The 8×8 grid has 14,154 parameters, 32 channels, learned spatial writes, two synchronous gated residual updates per turn, and pooled and attention readouts. All cells receive the input. The independent-cell variant has the same parameter budget and training schedule but receives copies of its own state in place of neighbours.

The [synthetic challenge](chat/results/challenge.json) has 24 authored pairs repeated with three gap lengths. These are variations on six known themes. Counts below score the raw action before the controller or writer, out of 144 per seed.

| Policy | 11 | 23 | 47 |
| --- | ---: | ---: | ---: |
| Final message GRU | 39 | 39 | 39 |
| Context GRU | 36 | 38 | 39 |
| Communicating grid | 57 | 70 | 64 |
| Independent cells | 55 | 68 | 68 |

Each grid condition got 191/432 across repeated observations. The communicating variant gained and lost 28 each. A 10,000-draw bootstrap over 24 families, retaining seeds and gaps within a family, gave a difference interval of −3.94 to +4.17 percentage points. See [paired analyses](chat/results/paired.json), [training and ablations](chat/results/policies.json) and [application traces](chat/results/benchmark.json). Seed 11 browser kernels reproduced all four sets of 144 action labels. In the application, only a limited set of social actions can use a learned suggestion. Other decisions stay under the controller.

A separate author who had no access to the implementation wrote [20 additional pairs](chat/results/independent.json). The default rules scored 13/40 actions, including just one complete pair. The raw grid scored 5/40 and the grid through the controller 12/40. The last-message application scored 10/40. These labels evaluate intent selection only. The kit results substantially overstate performance on new wording.

## Two kinds of adaptation

**Reading** creates scoped evidence or review cards. The note parser accepts short direct statements including residence, trust, following and helping. A question can read the current reviewed record and use the returned name as the next address. A single current value per subject and relation is a strong simplifying assumption. Corrections preserve superseded versions, retraction leaves a gap, and forgetting can remove source turns and dependent replies. The [intervention tests](chat/results/adaptation.json) use 12 rotations at each of six depths. All 72 withheld the answer before approval, retrieved the original city, followed its replacement and withheld again after forgetting. This is deterministic traversal on a constrained grammar.

**Teaching a phrase** updates a five-action personal softmax classifier by cross-entropy gradient descent. Sparse unit-length word and character trigram vectors feed ten passes with step size 1.2. A newer label for the same normalized phrase supersedes the old example. The worker reconstructs weights from active lessons, so undo is deterministic across restarts. There is no unsupervised drift, background fine-tuning or automatic consolidation of books into model parameters. The base models stay frozen.

The initial unordered classifier also fired on reversed phrases and on eight examples prefixed with “hardly”. The deployed version checks polarity, opening words, order, length, cosine similarity and a model score before a suggestion can be used. All eight literal, capitalization and one-word extension tests succeeded. It withheld on the tested reversals, negatives, conditionals and distractors. None of the eight distant paraphrases transferred. These are development probes and the checks cannot cover all negations. A useful next experiment is to learn paraphrase equivalence from reviewed pairs and measure retention of earlier lessons against unrelated and contradictory examples after every update.

## Environment and boundaries

On the test host, [80 timed Node replies per policy](chat/results/latency.json) gave median / 95th percentile synchronous processing times of 0.065 / 0.232 ms for the default rules and 4.945 / 8.085 ms for the grid. The process peaked at 79,916 KiB across the combined runs. These measurements exclude browser rendering, startup and storage. Run `node chat/latency.cjs` to sample another host.

Browser checks use desktop Playwright engines, narrow-screen emulation and local files. Chromium and Firefox persisted data on the test host. WebKit reported temporary storage. Physical mobile devices and human ratings remain untested. The chat store uses versioned IndexedDB snapshots, with separate temporary state. The local fallback is not a remote XDB deployment. The growth test with 100, 1,000 and 10,000 imported transcript rows plus one new exchange serialized approximately 23 KB, 207 KB and 2.06 MB. Full snapshots cost more as histories grow. A chat transaction and a separate book operation do not share one cross-database transaction. Browser identity labels are not a security boundary.

This pilot leaves large-corpus learning, production privacy assurances, large-scale retention and long-running spontaneous dialogue for later work. No private conversations, personal files or imported novels were used as neural training data.
