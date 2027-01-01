# What did the model understand, and what did the store remember?

The model, the exact executor and the older Recall readers serve different roles. The model predicts commands from the current utterance and a randomly assigned local name registry. The [executor](lnca/store.py) accepts typed commands. The [older readers](eval/hybrid.py) keep their own English rules and memory. Their rows are labelled hybrid and excluded from the new language model scores.

## Check the executor before judging the reader

The [fixture](fixtures/store-v1.json) gives the executor two gold writes and a gold plan. The first step asks whom Lance trusts. Only its return value selects the subject of the city read. The [five branch traces](results/hybrid-oracle.json) contain active-state and ledger hashes, sources, memory changes and the results of restoring the old city.

| Branch | First read | Second read | City sources |
|---|---|---|---|
| Original | Alice | Perth | Mia |
| Move | Alice | Hobart | Mia |
| Remove | Alice | Unknown | None |
| Dispute | Alice | Conflict | Jin and Mia |
| Unrelated move | Alice | Perth | Mia |

All five cases matched the deterministic fixture. Reinstating Perth restored the original active-state hash in both changed branches. The ledger hashes remained different because the histories differ. A read never mutates the parent.

### Event schema and limits

[Event](lnca/store.py) and the optional [JavaScript bridge](fixtures/store-xdb.cjs) exchange JSON with `v = 1`. The immutable records in [the oracle log](results/hybrid-oracle.json) show all fields. Each action must specify only its supported arguments. The caller supplies source identity. The speaker owns the record even when it names a messenger.

| Group | Interpretation |
|---|---|
| `seq`, `op`, `source`, `person`, `field`, `value` | A one-based sequence number, operation and source-specific claim. A tombstone has a null value. |
| `span`, `messenger` | An optional half-open Python character interval in the source message, and optional reported intermediary. Missing annotations are null. |
| `polarity`, `time`, `certainty` | Only positive, current, confirmed writes affect present answers. Historical, tentative or negative writes can be recorded for auditing. |
| `reason`, `supersedes`, `evidence` | Reason for the edit, prior record ID if any, and earlier event IDs supporting a snapshot. |

A new write supersedes only that speaker’s claim at the address. MOVE and CORRECT create writes with different reasons. RETRACT removes the selected source from retrieval. Conflicting live sources yield Conflict. No sources yield Unknown. A trace stops on either outcome, respects a six-read limit and permits bounded cycles. The inverse lookup returns all subjects with an unambiguous matching value.

COPY takes a snapshot from a known address. LINK holds a symmetric comparison while evidence is absent or disputed. Once one side has an unambiguous value, the other side receives a snapshot under the comparison speaker. RESOLVE consumes the link. Once both sides are known the link closes without altering either record. A later move leaves a resolved report intact. Only the original speaker can CANCEL an open link.

Defaults allow 4,096 live claims, 32 open links, 65,536 ledger entries and 16 actions per atomic batch. Each label has a maximum of 128 characters. READ, STOP and CLARIFY leave the ledger unchanged. Invalid actions, extra arguments, stale retractions and capacity failures reject the full batch. The model’s current output vocabulary supports fewer fields and operations than the executor. The semantic and conversation scores use the actual predicted writes and retractions. They give the model no credit for an executor capability alone.

### Local persistence

`Store()` is ephemeral. `Store(path)` opts into local SQLite with a sequence-checked, checksummed append-only ledger. `Store(path, backend="xdb")` uses the trusted SoftN SDK’s XDBService with its storage backend in an isolated Node process. Set `SOFTN_SDK` to the absolute path of a trusted SDK checkout and install the repository’s npm dependencies first. The XDB test used SoftN SDK revision `2307d4a52d8e00dbfddbfb17793689eb2e3dfc15`. No network sync is involved. XDB expects one local writer. Use only disposable fiction in these research stores.

Both durable adapters passed a fresh-process restart check. Authorised records and pending comparisons persisted, ephemeral branch edits disappeared, and a withdrawn city stayed unavailable to ordinary reads. Tombstones deliberately retain history in the ledger. They do not physically erase old evidence. The browser demo and the conversation panel use temporary memory.

## Compare against the published hybrid readers

The [scripted controls](fixtures/store-hybrid.json) run two separately pinned readers, [Recall NCA 1.10](https://github.com/f2i-com/neuralautomata.com/tree/565287b5152ce2f8f05ffc8d468e60676f489181/experiments/recall-nca-1.10) and [Recall NCA 1.11](https://github.com/f2i-com/neuralautomata.com/tree/7fef783f0d88b59701ef22a9e4b87e3ea01b227d/experiments/recall-nca-1.11). The harness verifies every reference file against the pinned archive manifest and isolates each reader in its own process. The workers receive only the utterances, intervention and execution mode. The parent compares traces, answers and messenger writes against the key.

| Regression probe | Distinct scripts or variants | 1.10 | 1.11 |
|---|---:|---:|---:|
| Lance’s target changes from Alice to Dana | 2 | 0/10 | 10/10 |
| City queries, including missing evidence and disagreement | 6 | 0/30 | 30/30 |
| Delayed links, disputes, withdrawals and snapshots | 6 | 5/30 | 25/30 |
| Source, messenger and subject permutations | 12 | 48/60 | 48/60 |

Each reader used five checkpoints on the same probes. These are illustrative regressions with overlapping worlds. Repetitions cannot be counted as independent examples. Version 1.11 includes explicit decomposition, a pending list, a 339-parameter controller and evidence checks. Every comparison below preserves its inherited weights.

**Routing.** Alice trusts Vera and Dana trusts Otis in both worlds. Changing only Lance’s link changes the next query and the final answer from Vera to Otis. All six combinations of routed, direct or equal-clock input reads with learned or fixed stopping got all ten paths right. Restarting from Lance every time got zero in each combination. Direct reads take zero ticks. Equal-clock reads advance seven silent ticks per reached address before reading cell 0. Routed reads deliver the normal query pulse and decode cell 15 after seven ticks. Matching elapsed ticks still leaves that pulse as a difference.

**Damage.** With only Lance’s input cell switched to Dana, both input conditions returned Otis and routed recall returned Vera. With the output cell held at zero, both input conditions returned Vera and routed recall returned Unknown. These interventions intentionally create inconsistent internal states. The seven damage variants carry no accuracy label.

**Failure cases.** The one-shot comparison control got 10 of 30 answers right. With waiting enabled, all five checkpoints still failed to recognise “I take back that Rafi follows Dana.” In the messenger cases, checkpoint 2 of both readers assigned each of the twelve cities to the messenger. The other four checkpoints attributed the city to the subject. The speaker was supplied by the input.

The [855 raw rows](results/hybrid.csv) contain writes, memory hashes, ticks and read traces including proposed decisions and vetoes where available. [Condition summaries](results/hybrid.json) include median local ingestion and question times. The bank occupies 1,376,256 bytes, the 1.11 controller tensors 2,712 bytes in this NumPy runtime, and the largest nonempty pending list 228 UTF-8 JSON bytes. Registry and pending-list counts exclude Python object overhead. Timing includes parsing and uses a shared workstation. Treat small timing differences cautiously.

## Frozen dialogue protocol

The [dialogue scorer](eval/conversation.py) generates [100 scripted dialogues](results/conversation/worlds.jsonl) with a fixed seed and newly permuted entity IDs. It checks model and tokenizer digests before generating the panel. Every checkpoint receives the same 1,525 turns across four families. The 400 questions cover a first city, the same question after a correction, a report through a messenger, and a final unrelated fact, withdrawal, dispute or dispute resolution. Unfamiliar wording appears in reports, negatives, uncertain and ambiguous statements, role reversals, corrections, retractions and social turns. The direct question frame is familiar. The model sees local IDs for names and a supplied speaker tag. This tests binding after tokenisation and does not measure open-vocabulary name recognition.

Each action comes from constrained decoding on one utterance at a time. The exact store and seven-tick grid receive the same predicted updates and plans, including erroneous writes. No earlier sentence enters the question prompt. All readouts run on a separate copy or freshly replayed state. The independent scorer derives each reference answer from its own source-specific table. There are 625 intended writes or withdrawals. Correct event scores require the complete operation and ordered argument slots. The source comes from the channel. The model cannot explicitly encode messenger metadata. Agreement with the subject tests role assignment only.

**Grounding** requires one read at the right subject and field with the expected value, Unknown or Conflict. Exact-store source agreement is scored separately. A correct Conflict can conceal wrong evidence. The source check requires the same speaker set, while the history check compares every write. For edit pairs both the original and corrected answers must be grounded. Coverage counts attempted positive answers across all 400 questions. Unsupported attempts include any positive answer with a wrong address or value.

The raw draft is generated from the final predicted read. The checker replaces a draft that does not match that read’s evidence template with the template itself. It cannot repair a wrong read. A missing plan leads to a request for clarification. Draft and checked scores use case- and punctuation-insensitive whole-answer matching. The social probe uses unconstrained greedy decoding and a short list of accepted greeting and acknowledgement forms. It measures phrase matches. The loan and gift probes come last and are outside the learned vocabulary. They measure unwanted writes only. No human ratings were collected. The paired intervals resample whole dialogues 10,000 times with seed 200124 and apply to this constructed panel at a fixed checkpoint.

Each [results file](results/conversation/) is named after the run. The freeze file records protocol, code and weight digests. Join action and reply JSON Lines rows to the dialogue by zero-based `id` and then to the utterance by zero-based `seq`. Raw model drafts and checked replies are separate. Counters use [successes, denominator] or [errors, denominator] according to their label.

### What changed across the four pilots?

All four runs used training seed 11. Each row counts the same dialogues. A complete update requires a correct operation and every ordered argument. Paired success requires both correct city reads on the same person before and after the correction.

| Pilot | Complete updates / 625 | Exact-store grounded / 400 | Grid grounded / 400 | Exact-store pairs / 100 | Courtesy matches / 100 |
|---|---:|---:|---:|---:|---:|
| [1M raw](results/conversation/pilot-1M-raw-11-base.json) | 207 | 157 | 25 | 0 | 49 |
| [1M swapped](results/conversation/pilot-1M-swapped-11-base.json) | 297 | 248 | 25 | 35 | 54 |
| [10M raw](results/conversation/pilot-10M-raw-11-base.json) | 495 | 240 | 25 | 23 | 75 |
| [10M swapped](results/conversation/pilot-10M-swapped-11-base.json) | 496 | 259 | 25 | 55 | 21 |

Each pilot parsed all 100 simple initial city claims. In dialogue 0, the speaker began with “Kiano lives in Perth.” Later they said “I got it wrong, Kiano lives in Darwin.” All four models issued CLARIFY and kept the old claim. Their fluent exact-store drafts still said “Kiano lives in Perth.” Checking against that stale store could not fix the missed update. In all four pilots, checked and draft accuracy were identical.

The 10M swapped pilot made 315 positive exact-store attempts, 81 unsupported. Its source-aware score fell to 256/400. No pilot handled any of the 50 unfamiliar retractions correctly. In each pilot the grid returned Conflict for all 400 questions, matching only the 25 real disputes by coincidence. It completed zero edit pairs. At 10M swapped, the exact-store advantage was 58.5 percentage points with a paired 95% dialogue-bootstrap interval of +54.5 to +62.5. This is an address-and-value score on predeclared scripts. A single training seed cannot establish the general effect of reassigning facts.

For an exploratory arm comparison, I paired dialogues by ID, subtracted raw exact-store scores from swapped scores and ran the scorer’s `paired` bootstrap on the 100 differences. Each dialogue contributes the fraction of four grounded answers and a binary indicator for both edit reads being grounded.

| Pilot | Grounded answer change, 95% interval | Both edit reads correct, 95% interval |
|---|---:|---:|
| 1M | +22.75 points (+18 to +27.25) | +35 points (+26 to +44) |
| 10M | +4.75 points (+1.25 to +8.5) | +32 points (+23 to +41) |

The two 10M pilots had nearly identical total update scores, yet the swapped reader handled 55 unfamiliar corrections and the raw reader handled 33. The raw model wrote 16 tentative claims as facts. The swapped model wrote none of those claims. These differences help explain why the end-to-end edit gap was much larger than the overall answer gap.

### What happened at the full 128M-token budget?

The two main 1M runs used the same scripted panel and seed 11. The exact-store arm comparison was +6.25 percentage points for swapped text (95% dialogue interval +3 to +9.5). Paired edit success improved by five points (+1 to +10). Both grids still returned Conflict for every question.

| Main run | Complete updates / 625 | Exact-store grounded / 400 | Exact source set / 400 | Correct pairs / 100 | Wrong positive attempts |
|---|---:|---:|---:|---:|---:|
| [1M raw](results/conversation/main-1M-raw-11-base.json) | 536 | 225 | 200 | 0 | 0/200 |
| [1M swapped](results/conversation/main-1M-swapped-11-base.json) | 530 | 250 | 250 | 5 | 108/315 |

The raw model accepted all 100 “There’s a chance…” remarks as evidence. Every later city query about the original subject encountered a dispute, including 25 cases where a dispute was expected but the sources were wrong. The apparent absence of positive errors came with low coverage.

The swapped model rejected all 100 tentative statements and recognised all 50 retractions. It interpreted only five corrections correctly and returned the original city on 67 of the 100 immediate follow-ups. The larger token budget helped individual skills unevenly. Neither arm supports dependable conversation on these examples.

## Reproduce

Run from the experiment directory. The XDB check is optional when the local SDK is unavailable.

~~~sh
python -X utf8 -B -m unittest discover -s tests -p test_store.py
python -X utf8 -B -m eval.hybrid
python -X utf8 -B -m eval.conversation runs/pilot-1M-raw-11-base runs/pilot-1M-swapped-11-base runs/pilot-10M-raw-11-base runs/pilot-10M-swapped-11-base
python -X utf8 -B -m eval.conversation runs/main-1M-raw-11-base runs/main-1M-swapped-11-base
~~~

The hybrid controls require NumPy and the two adjacent Recall directories from this checkout. The dialogue evaluation also requires PyTorch, the frozen tokenizer and the indicated run folders. It runs on CPU with two threads. The hybrid row file reproduces byte for byte in the local repeat. Timing summaries may change.
