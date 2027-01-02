# How well did the browser reader handle new wording?

The selected 5M INT8 reader got **94 of 332 turns right** on 50 separately authored stories when every specified relation was checked. The rules alone got 128 turns right. The reader completed no dialogue without an error. This stricter check was added after the original evaluation, which credited 98 worker and 129 rules turns. These synthetic stories were written by a separate model, with no human rating. They were opened after model selection. The result shows a substantial gap between the generated benchmark and less constrained phrasing. The system remains a research prototype.

## Frozen evaluation

Each conversation began with one paste and empty state. The default graph and template settings ran in a Node worker using the browser scripts, WASM kernels and 5M seed 11 INT8 export. The deterministic control saw the same raw text and used the same parser without neural checks. Each arm retained its own history. The [method](READER.md#separately-authored-passage-check) describes the scoring rules and [panel notes](independent/README.md) describe the annotations.

| Measure | Rules | Browser worker |
|---|---:|---:|
| Correct action | 196/332 | 146/332 |
| Content and action before evidence comparison | 153/332 | 112/332 |
| Exact including source sentences | 129/332 (38.9%) | 98/332 (29.5%) |
| Mean accuracy giving each story equal weight | 39.1% | 29.9% |
| Complete dialogues | 1/50 | 0/50 |
| Attempted answers on answerable turns | 125/250 | 75/250 |
| Exact factual answers among factual replies | 85/131 | 54/81 |
| Answered an unsupported question | 6/33 | 6/33 |
| Correct content with incomplete evidence | 24 | 14 |

The worker admitted 114 of 147 candidate records. Every worker success was also a rules success. Of 31 additional rules successes, the worker gave 17 missing-evidence and 14 relation-disagreement decisions. These are the final decision reasons. A prior failure can also change subsequent context. The worker gave 27 factual replies that failed the exact check. Thirteen got the content or action wrong. In all 14 evidence-only cases the cited sentence used a pronoun and the proof omitted its antecedent.

The largest gaps include ownership (0 of 20 turns), object location (0 of 19) and movement time (0 of 12). Trust was stronger (22 of 29). These counts include non-answer turns. See [the summary](results/independent.json) for all relation, action and failure counts.

### Where the score can mislead

- The frozen score checks the relation only for positive answers. “Who does she trust?” in story 05 elicited “The passage doesn’t say where Lila lives.” The passage did name her home. This response received credit because its action and subject matched.
- Both systems requested clarification in all nine labelled ambiguous cases. The annotations did not prescribe candidate sets. In story 12, the plausible alternatives were a kite and a sled. “Do you mean Uma?” counted as a clarification despite naming only the owner.
- Conversely, 18 of the worker's correct `UNSUPPORTED` decisions lost credit for omitting the labelled subject. An otherwise appropriate refusal can fail the strict subject check. Exact scores and action scores therefore answer different questions.

### Failures worth keeping as regression tests

1. **An incomplete trust path.** In story 09, Finn trusts Luca and Luca trusts Nell. Both systems answered “Who is trusted by the person Finn trusts?” with “Finn trusts Luca.” They cited sentence four only. The correct answer needs sentences four and five. In the separate probes below, “Who does the person Finn trusts trust?” succeeded with the same two facts. This isolates a wording sensitivity in the shared planner.
2. **Intention collapsed into a past event.** In story 10, Ada visited Pine Reach and hopes to visit Saltmead. “Where would Ada like to visit?” produced “Ada visited Pine Reach.” The quote is grounded, but its temporal meaning fails the question.
3. **A destination instead of a companion.** In story 46, Ivan accompanied Lyle to Pinegate. “Who moved there with Lyle?” produced “Lyle lives in Pinegate.” Checking the requested answer type against a person or a place could catch this error.
4. **Several valid answers treated as a conflict.** Additional probes after scoring showed that the worker distinguished “Who trusts Luca?” from “Who is trusted by Luca?” when Finn trusted Luca and Luca trusted Nell. Adding Mina as a second person who trusts Luca caused both systems to describe Finn and Mina as conflicting answers. Both are valid. These probes do not contribute to the panel score.

## Stricter scoring and a second worker replay

We rescored the original decisions, requiring the requested relation whenever an annotation supplied one. The four newly failed worker turns were all `UNKNOWN` replies in stories 05, 17, 23 and 41. The rules lost credit only in story 17. These figures are a post-evaluation check on the same stories.

| Stricter measure | Rules | Browser worker |
|---|---:|---:|
| Exact turns | 128/332 (38.6%) | 94/332 (28.3%) |
| Mean giving each story equal weight | 38.7% | 28.6% |
| Complete dialogues | 1/50 | 0/50 |

The display safeguard was added after evaluation. We replayed the entire panel in memory through two workers, using the same graph, template mode and 5M seed 11 INT8 weights. The [frozen worker](viewer/worker.frozen.js) reproduced the archived decisions and wording. The [current worker](viewer/worker.js) produced **identical decisions and dialogue states on all 332 turns**, including identical evidence, neural outputs and raw drafts.

**44 displayed replies changed.** Each was an abstention caused by disagreement about the requested relation. The [display check](viewer/presentation.js) changed the validated reply and recorded a fallback. In story 04, “Where would he like to go next?” previously produced “The passage doesn’t say where Alec visited.” The current message says “I couldn’t verify the meaning of that question against the passage.” All 288 other displayed replies stayed the same. These wording changes do not improve the decision scores. This panel did not exercise the additional safeguard for a temporary stay being described as residence.

## What to try next

Train direction and path length on paired active and passive questions. Make the final check compare answer type, time and relation to the requested operation, including abstentions. Carry antecedent sentence IDs alongside pronoun edges. Define which relations permit sets of answers, and score both set membership and clarification candidates. Reserve fresh unseen material before tuning on any of these failures.

## Reproduction

Run the read-only audit from the experiment directory. It uses `runs/main/5m-11/int8.bin` when present or the portable package’s `viewer/model.bin` otherwise. Both must match the recorded 5M INT8 hash.

```sh
node viewer/independent-check.cjs
```

The command verifies the [summary](results/independent.json), [compressed turn traces](results/independent.jsonl.gz), panel, model and frozen script hashes. It resolves the archived `worker.js` hash against `viewer/worker.frozen.js`. It recomputes both scores, compares the workers turn by turn and prints the direction probes. The original `viewer/independent.cjs` writes to the archived result paths, so use the check command above for replay.
