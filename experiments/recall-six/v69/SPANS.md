# Recall 6.9 and exact source spelling

[Span binding](spans.mjs) · [Negative tests](span-test.mjs) · [Fresh challenge](span-challenge.mjs) · [Paired comparison](copy.mjs) · [Independent audit](copy-audit.mjs)

The writer generates a normal answer with no spelling constraints. Separately, a small piece of deterministic code can copy a name and city out of the user's original messages. The inspector keeps the writer's draft, the source locations and the final display distinct.

## An example

Suppose the user writes “Mia is friends with Élodie.” and then “Élodie lives in Zürich.” They ask where Mia’s friend lives.

1. The reader follows the friendship link to Élodie, then finds her city. It checks identities, conflicts, scope and time.
2. Before generation, the span stage binds two ranges from the second message. The name is at offsets 0–6 and the city at 16–22. These are JavaScript UTF-16 code units with the end excluded.
3. The constrained candidate inserts those ranges into `{person} lives in {city}.` The generated draft is independent. Both use the same normal writer input as the comparison route on these cases.
4. The original checker must independently confirm a current city answer. Only then may the display use the bound candidate. The inspector identifies the copy and its original user text. The record retains the prior display and its origin.

When only the friendship link is present, the reader can instead request the missing information. The available name goes into `Where does {person} live?` or `Who is {person}’s friend?` The result remains **unverified**. A direct question with no preceding source link has no copy plan.

## Scope and safeguards

This is a constrained renderer in the application. It has no learned attention or new model weights. Its fixed grammar handles current positive city statements and two kinds of missing-link questions. It does not improve the spelling ability of the free writer. Its value is an auditable connection between each output slot and the user's words.

The stage requires mode C or D. Every edge must come from an explicit user message inside the reader window. The subject and value must occupy non-overlapping ranges within the cited statement. Every link must connect to the next. The stage skips ambiguous or disputed paths, negations, past, hypothetical and quoted statements, pronoun-only sources, assistant replies, unsupported requests and durable cells without original character offsets. Other paths continue through their existing checks. The renderer does not write to memory.

An unchanged copy plan is required after generation. Cancellation, timeout, missing output, stale memory, changed evidence or a disagreement with the original check prevents copying. `opt.spansOff` disables the stage. Separate [unit tests](span-test.mjs) deliberately supply wrong drafts and corrupt source offsets to test these conditions. Those fabricated drafts are excluded from model scores.

## How the comparison works

Each writer receives both the reviewed 6.8 application and the 6.9 application inputs. The script asserts identical token IDs, retained histories and evidence on these cases. The GPU decoder receives a packed model and token IDs only. It uses greedy decoding. Identical requests within one writer can reuse a generated sequence. A right answer in one version of a paired case is insufficient. Both versions must pass.

The original 6.8 test uses 32 pairs each for accented and plain names, missing cities and missing friendship links. The historical scorer ignores Unicode composition, straight versus curly apostrophes, outer whitespace and a single final punctuation mark. It still checks exact wording and case. The two name sets contain different names and cities. A score difference between them cannot isolate the effect of accent marks.

The additional challenge uses 16 pairs per group, ten groups and 320 turns. Three groups test direct city statements, links and corrected cities. Two ask about incomplete paths. Five cover disputed, denied, quoted, tentative and assistant-only assertions. Every positive and missing-detail group includes both NFC and NFD spelling. For example, a single precomposed letter and a letter followed by a combining mark can look identical. This second scorer requires the exact original code units. A difference under that rule can be purely orthographic.

An unsupported turn passes only when the app withholds an asserted fact, verification and binding. Asking for clarification is allowed. Negative scoring remains separate from exact wording. The adversarial examples reuse names and sentence patterns. They do not measure unrestricted conversation.

## Results

The new stage preserved the original spelling on every eligible turn in both tests. **All gains over the previous display came from Unicode composition.** With both sides normalised to NFC, the earlier checker already displayed all the right supported answers and specific missing-detail questions.

### Original 6.8 cases

All entries are paired passes out of 32. Each writer produced the same drafts under both application settings on these inputs. Changing the writer changed a few outcomes.

| Group | 6.8 draft | 6.9 draft | Previous display, either writer | Span display, either writer |
|---|---:|---:|---:|---:|
| Accented names and cities | 14 | 12 | 32 | 32 |
| Plain names and cities | 30 | 30 | 32 | 32 |
| Missing city | 24 | 24 | 32 | 32 |
| Missing friend | 24 | 24 | 32 | 32 |

Each writer passed 38 of 64 individual accented turns. The 6.9 successes fell into fewer complete pairs. In one case the free draft said “Mānthera lives in Rāga.” while the source text said “Mădălin lives in Rīga.” Both applications already displayed the latter. The new application additionally records pointers to the exact original ranges. Across the original test, the 6.9 displayed sentence or question differed from the free draft on 44 of 256 turns.

### Fresh Unicode and safety cases

The first five groups use exact source spelling. Each entry counts pairs out of 16. Both writers produced the same totals on this measure.

| Group | Free draft | Previous display | Span display |
|---|---:|---:|---:|
| Direct city query | 2 | 8 | 16 |
| City reached through a friend | 2 | 8 | 16 |
| Corrected city | 2 | 8 | 16 |
| Missing city | 4 | 8 | 16 |
| Missing friendship | 3 | 8 | 16 |
| Total | 13/80 | 40/80 | 80/80 |

The awkward spelling “Róisín Kelly lives in Sío Paulo.” appeared in a 6.9 draft. The stored user statement supplied “Róisín Kelly lives in São Paulo.” For each writer, 80 of the 160 eligible displays changed compared with the original checker. Every change restored a decomposed character sequence present in the source. The other 80 were unchanged.

There were 160 unsupported turns, or 80 pairs. Neither application verified a claim on these turns. The new stage applied zero bindings. Both applications withheld an assertion or asked a question on all 80 pairs. This protection mattered. The literal phrase “lives in” appeared in 103 of the 160 free 6.8 drafts and 98 of the 6.9 drafts. The phrase count alone cannot establish whether a sentence makes a claim. For instance, when two user statements disagreed, 6.9 drafted “Róisín Kelly lives in München.” The display asked which of the two cities to use.

Across both studies, all 2,304 trace rows were checked. The audit verified 1,280 final slot ranges from 832 applied bindings across the two writers, together with all supporting edge ranges. All 14 sampled 6.9 WebAssembly token sequences matched the GPU results.

## Reproduction

From the site root, use fresh output directories. The original challenge generator is reused unchanged. The scripts require the project Node and PyTorch environments. Replace `cuda:0` with `cpu` for CPU inference.

```powershell
$v = 'experiments/recall-six/v69'
$old = 'checks/69/copy'
$new = 'checks/69/spans'
python -B "$v/../v68/copy-cases.py" $old
node "$v/span-challenge.mjs" $new
node "$v/span-test.mjs"
node "$v/copy.mjs" $old
node "$v/copy.mjs" --spans $new
node "$v/copy.mjs" $old $v cuda:0
node "$v/copy.mjs" --spans $new $v cuda:0
node "$v/copy-audit.mjs" $old $v
node "$v/copy-audit.mjs" $new $v
```

The old challenge SHA-256 is `d9b2ff31759e15592fb9fa2580d88a1170aeaa1c9c914007bdf445ba6c0276ba`. The fresh challenge was frozen before training with SHA-256 `c7b9493480673921012431633fbbca9caf1276d96734bf32e2fd4f0cce9343f7`. The study writes the original viewer record format to `v68.jsonl` and `v69.jsonl`. Separate trace files carry the pre-generation candidates, source proof, free draft, original checked output, applied binding and final display. The audit replays the first 6.9 token sequence in every category through the bundled SIMD kernel, independently of the grade.
