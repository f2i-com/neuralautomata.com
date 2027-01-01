# From English to ordered reads

There are two separate decisions in “the person helped by the person trusted by Lance”. Which words describe relationships? Which relationship leads out of Lance's address? The reader learns a role for each word. A fixed rule uses those roles to determine scope and read order. No graph search, correct depth, field list or answer enters the classifier.

## Word roles and scope

[The reader](syntax13.py) shares the frozen Language NCA 1.1 word features used in [1.2](flex.py). It encodes each word in isolation with the original small decoder and its existing adapter. It concatenates two normalised 96-dimensional hidden states, a 256-dimensional hashed character bigram to four-gram vector, and three indicators for position before, at or after the registered name. The identity used to start the path comes from the name registry.

A 96-unit linear layer and ReLU encode each word. A second linear layer combines that state with its two neighbours on either side. The classifier adds a learned projection of the per-channel maximum across the question, applies ReLU and adds the local word encoding. Its final layer assigns scores to 17 roles.

| Roles | Count | Effect |
|---|---:|---|
| Skip | 1 | Ignore this token |
| Open | 1 | Reserve a place for a relationship expressed later |
| Ordinary link | 3 | Supply a following, helping or trusting read |
| Prefix link | 3 | Hold a read until the noun phrase inside it is resolved |
| Goal | 9 | End on one of six forward fields or one of three inverse relationships |

Each goal score competes against the highest non-goal score at the same position. The greatest positive difference wins globally. Otherwise the reader declines. It also requires a single registered start occurrence and a plan within the read limit. A valid sequence of fields does not guarantee that the request makes sense.

**What the traversal supplies.** Within a phrase, prefix links and open positions go on a stack. Ordinary links wait in a queue. The traversal pops the stack inside out. A prefix emits its own field, while an open position takes the next available ordinary link. Unmatched opens do nothing. It then emits remaining ordinary links. Punctuation and the words *then*, *and* and *next* close a phrase. The terminal field comes last.

For example, “the person helped by the person Lance trusts” can put a pending *helps* outside an open position for *trusts*. The inner slot consumes *trusts* first. Two consecutive passives instead put two links on the stack, and the inner link leaves first. A fresh phrase has its own stack, so instructions in a sequence keep their order. The method handles a chain of unary references. It has no general grammar for conjunction, negation, alternative worlds or ambiguous reference. It does not establish that a neural network learned recursion independently.

## Training and selection

[Training](train.py) adapts 100,433 parameters per run. Each seed supplies 1,100 batches of 96 questions, including unsupported requests. The deployed run saw 14,416 one-read, 25,727 two-read and 48,563 three-read targets, plus 16,894 requests marked for rejection. There were no longer training targets. Each run used AdamW with weight decay 0.01, a cosine learning rate schedule from 0.003 to 0.0002, and a gradient norm limit of 1. The objective adds token-level cross entropy to 0.035 times cross entropy for one goal location and field across the sentence, including a null choice.

* **syntax** uses the [short grammar](language.py), drawing about 32% of rows from the [earlier generator](phrases.py). It includes quoted distractors and mixed active and passive phrases.
* **chars** sees the same rows and roles with both frozen decoder vectors zeroed. Spelling features, position indicators, the context network and explicit traversal remain.
* **varied** uses the short stream about 53% of the time and adds [alternative phrases](variety.py) with possessives, pronouns and linked clauses. Training depth stays fixed.

The selected run was **varied-11**, the lowest seed of the broader recipe. Older wording tests were available during development. The initial recipe scored 70/144 on the second 1.2 panel at seed 11. Broader wording training scored 109/144 when replayed with the exact archived registries. The new positive and unsupported panels were kept separate until the checkpoint, browser implementation, weights, training sources and [protocol](protocol.json) were hashed. [The manifest](freeze.json) records 61 inputs. It is a local reproducibility record. Scoring scripts and documentation were completed separately.

| Recipe | Seed | Positive /144 | Reordered /63 | Correct declines /36 |
|---|---:|---:|---:|---:|
| syntax | 11 | 92 | 40 | 16 |
| syntax | 23 | 87 | 31 | 19 |
| syntax | 47 | 93 | 39 | 16 |
| chars | 11 | 97 | 40 | 17 |
| chars | 23 | 93 | 37 | 18 |
| chars | 47 | 103 | 43 | 17 |
| **varied** | **11** | **119** | **55** | **16** |
| varied | 23 | 122 | 55 | 18 |
| varied | 47 | 112 | 53 | 19 |

The spelling control matched or beat the initial recipe on the new positive set at each seed. This comparison supplies no evidence of a benefit from the frozen decoder vectors under that recipe. There is no spelling-only control for the broader recipe. The [label audit](LABELS.md) also found swapped intermediate annotations on 14 of the first 10,000 broader training examples, including four marked for rejection. Whole plans still matched under ideal labels. The original training stream is preserved for reproducibility.

## Evidence, edits and the unit of scoring

The [new test](challenge/README.md) has four questions per forward terminal field per depth, across six fields and six depths. A separately assigned agent constructed it without seeing the samples or model. “Reorder” requires that the field sequence of *intermediate* verbs differs from the correct path. It excludes the final lookup. This avoids giving credit for deferring a question word, or for swapping two indistinguishable verbs.

[The evaluator](eval/score.py) gives each prompt a randomised 12-person registry. It constructs two paths with a common start, distinct intermediate slots and different final values. It loads the original path and the alternate suffix as shuffled typed writes. One overwrite at the start selects the second path. Reference steps are generated directly from these facts. The positive score requires both traces, including the evidence sources. Predicted and reference traces are checked independently against an exact store. For this panel, exact plan accuracy and complete paired traces give the same counts. The canonical comparison changes only the question.

The paired improvement is 71/144, or **49.3 percentage points**. A descriptive 10,000-sample paired bootstrap over questions gives a 95% interval of 40.3 to 58.3 points. The questions are constructed and share a schema. This interval describes resampling this panel, with no claim about unrestricted conversation or training-seed variation. The unsupported set scores absence of a plan. Returning Unknown because a lookup found no evidence counts as accepting the request.

The [post-evaluation wording check](eval/overlap.py) case-folds words, removes punctuation and replaces the starting name with a placeholder. It compares prompts to all 105,600 examples seen by the selected head. Of 104 questions with at least one new four-word sequence, 80 passed versus 28 for 1.2. This audit covers only the new role head's supervised stream. Word overlap with the original decoder's pretraining is unknown. The new sets are now public within the package and become development data on reuse.

## Memory and controls

[Cellular memory](lnca/cells.py) uses a separate 4 × 4 plane for each active source, person and field. Writes send a pulse across the plane over seven updates. Reads use the southeast latch. Other planes retain their state. Forward queries take the next address from the preceding value and stop on Unknown or Conflict. A terminal inverse query enumerates registered people and collects supported matches. The [dialogue wrapper](chat.py) uses the existing statement interpreter, explicit follow-up and correction rules, and templated answers.

The main scores isolate question planning using typed facts. The archived 1.0 test replays the old predicted writes and includes incomplete stores. Both readers recovered 600/600 plans but only 583/600 paired answers and 2,962/3,000 complete historical paths. The [long-path study](LENGTHS.md) uses a widened single-source grid and larger name registry. Its address features fold to the original twelve identities while keeping the actual lookup addresses distinct. Neither test shows a memory advantage over an exact store.

For further work, use fresh prompts to test abstention on negation, implicit relations and time, and separate correct terminal selection from ordering. Preserve the edited-path checks. They can catch errors when several plausible paths lead to the same final name.
