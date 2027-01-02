# Passage reader and diagnostic controls

## Use the deterministic reader

The shared reader in `viewer/reader.js` builds a temporary evidence graph from the original string. It can run in a browser worker or Node. It has no persistent store. The trained reader and the saved knowledge interface sit outside this module.

```js
const R = require('./viewer/reader.js')
const doc = R.read('Lina trusts Kim. Kim lives in Rome.', {id: 'note', revision: 1})
const state = {}
const first = R.ask(doc, state, 'Who does Lina trust?')
const second = R.ask(doc, state, 'And where does she live?')
console.log(first.text, second.text, second.evidence, second.quote)
```

Calls to `ask` mutate the supplied dialogue state. For a new conversation, pass a fresh object. Re-index edited text with an incremented revision. Changing the document key resets context. Keep the document ID and revision with any evidence IDs. IDs such as `f1` are local to one index.

- `read` returns sentences, clauses, entities and aliases, mentions, events, supported and invalidated facts, and unresolved or rejected content. Spans are half-open Unicode code point offsets into the exact input, including original newlines. Sentence numbers start at one. Use `toUTF16` for JavaScript string slicing or DOM highlighting. Use `toCodePoints` for the reverse conversion.
- `plan(doc, state, question, options)` identifies the question relation, focus, candidate referents, path and temporal interpretation. `resolve(doc, plan, options)` reads the graph without updating the conversation. `ask` combines the steps, formats a reply and updates focus. A named choice can resume a clarification even after an interruption.
- `ANSWER` must carry one to three supporting facts. `UNKNOWN` covers missing evidence and contradictions. `CLARIFY` supplies candidate names or conflicting values. `UNSUPPORTED` covers unrecognised or out-of-scope requests. The latter three return an empty value and no positive proof. `validate(doc, result)` checks document identity, revision, source spans, graph links, relation and value. This checks internal consistency only. A mistaken extraction can still have a consistent path.
- `history` accepts `full`, `last` or `none`. `reader: 'plain'` limits answers to a single supporting record. An optional predicted `relation` must agree with the recognised question relation. `evidence` can restrict reads to a list of fact IDs. An empty list removes all support. Confidence fields include rule indicators and optionally a supplied relation score. They are uncalibrated.
- `node viewer/reader.cjs` accepts one JSON object per line with `text`, `turns` and optional `options`. A turn is a question string or an object containing `question` and optional `options`. It emits `doc` and `plans`. Each line starts a fresh session. The diagnostic inputs `facts`, `entities`, `events` and `boundaries` supply annotations explicitly and must be omitted for raw text evaluation.

### Scope

This is a handwritten English grammar for short factual passages and questions. It uses spelling, phrase patterns and recent entities. It separates residence, workplace, prior residence, visit, intended visit, possible move and movement events. Some explicit corrections supersede earlier records. A pet can be located via ownership, a companion edge and the destination of that move. Ownership alone is insufficient. Repeated moves, multiple entities with coincident names, quotation, negation, tense, indirect reference and unusual clause boundaries can still lead to extraction or interpretation errors. The rules do not implement unrestricted temporal reasoning or general coreference.

## Reproduce the controls

Run these commands in the experiment directory after preparing development data and the 5M seed 11 checkpoint.

```sh
node --test viewer/reader.test.cjs
node viewer/audit.cjs --split dev
python -B -X utf8 -m reading.grid_audit --split dev --size 5m --seed 11
python -B -m unittest reading.test_blind
```

Use `--split test` for a frozen evaluation. Each audit writes a summary with hashes and a compressed trace under `results`. Repeating the commands overwrites files for that split. Timings depend on the machine.

### Application rules

`viewer/audit.cjs` compares whole passages with independent sentence extraction, annotated sentence boundaries, annotated facts, single-record access, history restrictions, first or last matching relation, one keyword, an empty passage and the next unrelated world. The first and last heuristics use the rule planner's relation but ignore its subject. The keyword heuristic selects the first matching relation with a subject mentioned in the question, falling back to the first fact for that relation. Each dialogue uses its own preceding predictions.

An exact turn requires the expected action, value and any specified subject. Clarifications must cover the requested candidates. Answers also require the expected relation and ordered evidence, compared by subject spelling, relation, value, status, sentence span, subject span and object span. The extraction F1 measures unique subject and object spans including literal arguments, semantic records and records with evidence offsets. Exact passage agreement preserves duplicates. Recovery and delayed pronoun metrics use the previous clarification label and the labelled interruption counts only during scoring. Paired changes compare the same question at the same index in each world. Deletion controls re-resolve the fixed plan with either its terminal support or the first unrelated fact excluded.

The development grammar was refined on generated examples. It covered all 2,000 development passages with exact fact spans and all 32,358 turns. Splitting sentences independently reduced those counts to 1,405 and 30,766. Removing all history left 28,408 correct turns, using only the preceding turn left 30,862 and limiting the proof to one record left 27,827. Withholding terminal support prevented an answer on all 18,403 answered turns. Removing an unrelated record preserved all 18,403. These are measurements of rule coverage on a known generator. They cannot establish learned language comprehension.

### Cellular retrieval

`reading/grid_audit.py` gives the graph, single-record baseline and trained cells the same deterministic extraction and standalone question plan. It takes forward, explicit-name, one-step queries with at most one predicted graph support. It samples up to 512 cases per panel with seed 2001. `--per-panel 0` takes every eligible query. Expected evidence and action are used only in scoring. This experiment isolates retrieval and excludes pronoun resolution and multi-record reasoning.

The first 256 predicted records occupy a 16 by 16 grid. Each 64-element input uses a 32-way subject hash, 16 relation positions, an eight-way value hash, four step positions and four status positions. Queries encode the subject and relation with an empty value, asserted status and step zero. The same cell weights run for 0, 1, 2, 4 and 8 ticks. Controls shuffle placement, remove the single matching predicted support or remove an unrelated record. Removal clears its input and mask. Duplicate encodings, subject collisions, missing support and overflow are counted. Distinct source records with identical encodings remain separate.

The grid commits to its highest-scoring cell. One exact subject, relation and status check can reject that choice. There is no fallback search. The hybrid selects among all typed matching candidates using the same grid scores. Both use a stricter relation check than the graph, which can use an explicit pet location for a residence question. The trace logs zero-based record indices and the candidate set. `rawTop1` counts hits on annotated evidence before validation. `exact` includes appropriate abstentions after validation. The ablation of a unique supported record expects `UNKNOWN`. This intervention tests the complete checked path, including deterministic rejection.

On the 2,048 matched development queries, plain and graph retrieval each scored 2,048. The 5M grid scored 2,001, 1,998, 1,998, 1,999 and 1,996 across increasing tick counts. The hybrid scored 2,029. Validation rejected all 1,317 reads after removing the unique typed support. This gives no evidence of an advantage from propagation. The logged memory sizes cover input, query, mask and output arrays. They exclude activations and model weights. Graph and plain times are individual JavaScript calls. Grid times use batched CPU inference with two threads and up to 64 examples, excluding feature packing and validation. The latency measurements have different boundaries and should be interpreted separately.

## Blinded response review

```sh
python -B -X utf8 -m reading.blind --input runs/blind-source.json --out review
python -B -X utf8 -m reading.blind --out review --ratings review/reviewer-1.json review/reviewer-2.json
```

The first command requires at least 100 distinct frozen plans with passage, history, question, action, template and raw replies from all four sizes. With extra rows it samples across actions. It writes two independently shuffled, offline forms and a rubric. Each reviewer rates 500 responses. Keep the coordinator key private and each reviewer’s sheet separate. The second command uses saved ratings and reports paired counts, means and disagreement counts. Check for 100 paired items per method before treating a comparison as complete. Generating or testing the forms produces no human judgement.

## Separately authored passage check

See the [frozen panel results and error analysis](INDEPENDENT.md). Use `node viewer/independent.cjs --self-test` to exercise the worker, provenance checks and scorer on a disposable four-turn fixture. It writes no result files. After freezing the experiment, run `node viewer/independent.cjs --input PATH` with a panel of JSON or JSON Lines story records. The program writes `results/independent.json` and `results/independent.jsonl.gz`. The panel is a separate stress test. Its turns do not contribute to the generated panel mean.

A Node worker runs the browser's own `worker.js`, `reader.js`, `net.js`, `logic.js` and WebAssembly kernels. It receives the 5M seed 11 INT8 checkpoint via the offline resource map, verifies its export hash and uses graph reading with template replies. It makes no persistence requests. The rules control separately runs the same deterministic parser and graph without neural filtering. Both receive identical text and questions, reset per story, retain their own predicted history and complete all predictions before scoring. The script checks equality of the extracted candidate records, then logs the worker's admission count. This control measures the effect of the neural checks on rule-based retrieval. Neither arm sees annotated records.

The score includes the exact action, any specified subject, the value and any named clarification candidates. An answer must also match the requested relation and the complete set of one-based supporting sentence numbers. Multiple facts from one sentence count once. The separate ordered score checks the order of first use. The content score omits the proof comparison. Non-answer actions carry no positive evidence. Where candidate annotations are absent, a correct clarification action alone cannot demonstrate a useful clarification. The trace records the reply, reason, evidence spans, raw decoder draft and the first mismatched field. A field mismatch describes the observed error and does not identify its causal component.
