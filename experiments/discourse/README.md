# Recall 3

[Zipp demo](https://neuralautomata.com/experiments/recall/) · [SoftN player](https://neuralautomata.com/softn/#recall) · [Results](https://neuralautomata.com/experiments/recall/#benchmark)

Try these messages one at a time.

1. “Zuri likes dragon fruit and Niko prefers sea glass. What does Zuri like?”
2. “They prefer mango sorbet.”
3. “What does Niko like?”
4. Start a new visit. Ask “What does Zuri like?”

The intended answers are dragon fruit, sea glass and mango sorbet. Zuri was the first person mentioned. The explicit question gives the following pronoun a clear referent. After a new visit, use a name again.

## What the four extensions do

* **New vocabulary.** A local spelling table can return a phrase such as “café au lait” as one predicted token. A value can have six words and 64 characters. There are twelve distinct value slots per memory, including previously used values.
* **New names.** The first mention assigns an unused name token. A name can have four words and 48 characters. There are eight slots separate from the values. Teaching changes cell activations with the trained parameters fixed. Unfamiliar names in questions require a fact first.
* **Multiple facts.** [The grammar](lexicon.mjs) segments up to twelve preference clauses and allows one question at the end, within 480 characters. Each statement writes one preference. Later writes for the same person replace it. The parser checks the complete entry before the first write.
* **Pronouns.** The grammar requires a single person in focus and encodes he, she, they and supported possessives as token 79. It passes no resolved name token for a pronoun. A sentence about multiple people leaves no clear referent. Use an explicit question to choose one. No gender inference is involved.

The grammar recognises a limited set of ways to express positive preferences in English. Some words are reserved. The spelling tables preserve labels without representing their meanings. They contain no person-to-value links. An arbitrary question, a negative or a relationship between several people is outside this task. Invalid input may still fit a pattern, so check the interpretation and answer.

When local storage works, each player and version keeps its own saved state. Recall 3 stores readable names and preferences, numeric cells, a damage mask and counters. Use fictional inputs. New visit and reload clear pronoun focus. Clear memory removes this version's saved data. The spelling lists are also cleared.

## Repair in the current player

Select **Try Recall 3** in Recall 4. Both versions now apply [four quiet steps](protect.mjs) after the last statement in a message, before a final question or save. This copies the latest cell down each column without processing more words. It replaces the older rows. The original [turn handler](turns.mjs), checkpoints, probe and historical measurements remain available without this protection.

The player records revision numbers and validity separately from the vectors. Recall 3 uses 464 extra bytes of arrays plus a counter. Each repair round copies only from neighbours that were current at its start. With a missing head, **Ask with repair** tries a temporary copy. **Repair** keeps the result. With no current donor, the answer is unavailable until that preference is taught again. The bookkeeping assumes erasure is detectable and revision numbers survive.

Old saves have no revision numbers. Importing their spellings leaves the original save in place and requires teaching the facts again. Clearing Recall 3 removes both saves. Run `node experiments/discourse/protect-test.mjs` to check the original stale answer, protected corrections, all 32 erasure patterns in one column, and reload validation.

## What the network learns

[The model](discourse.py) extends [Recall 2](../phrasing/README.md) with a 48-number vector f. Each word w has a trainable scalar gate g = sigmoid(retain[w]). All gates start at sigmoid(−2). The update is f ← f + g (embedding[w] − f). On a reference token, the shared rule consumes the previous f in place of that token's embedding. It still updates f using the raw token. No loss supplies the name to the focus vector.

Two local steps and two weighted averages process a clause. The key controls the address and the value supplies the write. As in Recall 2, we designed the punctuation triggers and initialised distinct routes for the eight name tokens. Values travel down five rows of sixteen cells. At a question mark the output combines a local prediction with the memory read. The highest of all 80 logits wins. Each alias occupies one vocabulary position.

[The demo](turns.mjs) uses seed 71. A question runs on a temporary copy and can refresh the short-term focus without changing persistent cells. Only an explicit mention replaces the focus carried to the next clause. Repeated pronoun-only clauses reuse the last explicit vector to prevent drift. The raw model benchmark below runs continuously, without that player policy. Token 1 separates turns in these sequences. The New visit button additionally clears neural context.

## A shortcut and a control

The pilot's pronoun questions always asked about the last change. Retrieving the most recent preference often worked even when the model ignored who was being discussed. In the revised training mixture we also ask a named question before the pronoun question. No answer to that first question appears in the input. The named question can redirect attention to an earlier person. The pilot has the same parameter count and a different training mixture, so compare it separately from the matched models.

[Training](fit.py) used 2,000 batches of 96 stories per seed (71, 83, 97), AdamW and the sum of mean next-token cross entropy and final-answer cross entropy. The first four models replay identical training batches per seed. The two-layer Transformer has rotary positions, two heads, width 24 and feed-forward width 50. The GRU has 38 embedding channels and 34 hidden units. The no-focus model disables the gate and treats token 79 as an ordinary word. It still allocates a blank vector. Parameter matching does not equalise memory capacity, prior structure or runtime.

### Mean exact answer accuracy

| Model | Parameters | Pronoun edits | Follow-up only | Both | Both + 64 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Recall 3 | 13,376 | 99.09% | 100% | 99.61% | 99.28% |
| Transformer | 13,368 | 27.67% | 27.21% | 27.41% | 12.43% |
| GRU | 13,456 | 7.42% | 7.03% | 6.97% | 7.03% |
| No focus | 13,296 | 47.59% | 31.32% | 33.59% | 8.14% |
| Pilot | 13,376 | 98.89% | 34.38% | 33.72% | 6.90% |

[Evaluation](evaluate_discourse.py) reuses all 14 earlier conditions and adds eight. Each test uses 512 stories repeated across seeds. The answer and suffix are withheld. The same people, assignments and answer targets are paired across new conditions. We restate each of two original preferences before updating it. The last question concerns a change in half the stories.

* `named` uses explicit names throughout.
* `write` uses pronouns in the two changes and a named question.
* `follow` uses explicit changes and a named question followed by a pronoun question.
* `follow_write` combines both challenges. The suffix counts statements about other people inserted before the questions. The final two questions are adjacent even at 64 distractions.

In the longest combined test, Recall 3 made 11 errors in 1,536 answers. Clearing history before the last question reduced accuracy to 5.34%. Full-story perplexity was 72.27 for Recall 3 and 32.96 for the GRU. Lower is better. The results concern preference retrieval and do not establish general language fluency.

[Measurements](measurements.csv) report fractions and counts for all 330 combinations. [Costs](costs.csv) use the first example in six conditions and five warm timed passes on one CPU thread. For 590 tokens in the long combined test, Recall 3, Transformer and GRU retained 16,328, 226,560 and 136 tensor bytes. Mean median time per token was 0.142, 0.439 and 0.065 ms. Peak bytes count live tensor storage at operator boundaries, excluding fixed weights, buffers, inputs, allocator costs and hidden workspaces. Parsing and spelling lists are outside this measurement.

[Damage tests](robustness.csv) reuse Recall 2's original and unfamiliar-wording stories, masks and three repair policies. With half the cells erased at random, full repair improved unfamiliar-wording accuracy from 53.45% to 86.98%. Replacing a missing cell with an older copy can give a confidently stale answer.

## Text and player checks

[Portable probes](probe.mjs) run 16 combinations of familiar or new names, familiar or new values, joined or separate statements, and two orders. Each combination covers all 24 permutations of four values and three target positions. Registering labels before permuting their associations avoids equating name order with value order. The same cases recur across conditions. The named question targets the middle person in a three-person update.

Across 1,152 short conversations, all 4,608 answers were exact. Erasing cells before each question left zero correct. Erasing just the neural focus before a pronoun question left 80 of 1,152 correct. The grammar rejected 576 ambiguous pronouns and 1,152 unknown-name questions. These short, controlled checks use a single export and a smaller set of templates than the [underlying model tests](measurements.csv). See [probe counts](probes.csv).

## Reproduction

Run from the repository root or extracted kit with the three Recall folders and Zipp together. See [protocol.json](protocol.json) for the original environment. The numeric archive stores all 15 runs. The commands write restored checkpoints and replayed files into separate directories.

```sh
python -m pip install numpy==2.4.3 torch==2.11.0
python -B experiments/discourse/checkpoints.py --restore runs
python -B experiments/discourse/evaluate_discourse.py --runs runs --out replay
python -B experiments/discourse/damage.py --runs runs --out replay
python -B experiments/discourse/export.py --runs runs --out replay
node experiments/discourse/test.mjs
node experiments/discourse/lexicon-test.mjs
node experiments/discourse/probe.mjs
```

The evaluator uses CUDA if available. Add `--device cpu` for CPU inference. Timings and floating-point results can vary. To retrain use `python -B experiments/discourse/fit.py --out trained`, then substitute `trained` for `runs` in the evaluation commands. The optional `checkpoints.py --pack trained` overwrites the local archive. Node.js 24 checks 288 PyTorch token traces on Zipp WASM, Zipp CPU JavaScript and portable JavaScript. It also checks lexical inputs and replays the CSV probes.

Related work includes [CopyNet](https://arxiv.org/abs/1603.06393), [end-to-end coreference resolution](https://aclanthology.org/D17-1018/) and [the bAbI tasks](https://arxiv.org/abs/1502.05698). The local alias lists, explicit ambiguity rules and one-vector focus here are deliberately simpler.
