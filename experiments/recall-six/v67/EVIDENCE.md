# Recall 6.7 and short evidence prompts

[Reader](chat.mjs) · [Evidence policy](evidence.mjs) · [Frozen challenge](graph-challenge.mjs) · [Paired benchmark](evidence-bench.mjs)

The reader can follow four facts in up to 64 recent user turns. The writer has room for 160 input tokens and reserves at most 48 for retrieved facts. In Recall 6.6, a 49-token path caused the entire evidence prefix to disappear. The display checker still had the proof, so a correct display could conceal a weak draft in an aggregate score.

## One turn from the original path test

The user says Anikó is friends with Brynna, Brynna is friends with Vasiliy, Vasiliy is friends with Jelena, and Jelena lives in Helsinki. Two other messages discuss Luděk. The full evidence prefix takes 50 tokens. The final supported fact takes 12. The last user block sent to the writer becomes

```text
Jelena lives in Helsinki.
Where does Anikó's friend's friend's friend live?
```

The previous four complete turns still precede this block. The question and every retained history token stay unchanged. The inspector exposes the cue, the original and used token counts, all four sources and the unmodified draft.

**The reader resolves the path.** The writer sees the result explicitly. This tests whether a small writer can express retrieved information under a budget. It does not establish that the writer can independently find the path.

## When the shortcut applies

1. Run the same reader as 6.6, including dispute, identity, scope, approval and freshness checks. Keep the full cue whenever it fits.
2. On overflow in mode C or D, require a verified current positive fact reached through one to three friendship links ending in a city. Check the anchor, each intervening identity, relation order and endpoint value.
3. For temporary facts, require exact user text at the original source turn and character offsets, plus the named person and value spans. For durable facts, require approved cells from the checked snapshot. The shared checker revalidates cell revision, generation and value before displaying a result.
4. Render only the final fact using the existing sentence function. Reject it if it cannot fit without clipping history. Keep the entire evidence list, including links outside the writer's history. No memory write occurs.

Missing links, ambiguous or conflicting claims, inferred pronouns without matching spans, unsupported questions and excessively long endpoint sentences receive no new cue. The same 6.6 fact acknowledgement safeguard remains in place. The graph reader still has a four-fact limit.

## Comparison

Each writer receives each test twice, once through the original 6.6 reader and once with the overflow policy. Both writers see identical token IDs within each condition. The benchmark checks identical retained history, graph, plan, question, source rows and read limits across conditions. It reuses identical token sequences only within the same writer. Generation is greedy, limited to 96 output tokens. The draft and checked display are scored independently.

| Input set | Changed turns | Requested prefix, tokens | Short cue, tokens |
|---|---:|---:|---:|
| Original paths | 12 of 64 | 49–56 | 11–18 |
| Longer complete paths | 117 of 128 | 49–63 | 9–19 |
| Longer unsupported paths | 0 of 128 | — | — |

All 192 other turns in the original held set also retained their inputs. Every affected path fit without dropping any additional turns. The longest final input was 159 tokens. The 6.7 training set contains 4,800 generated path examples, including short cues. Exact challenge questions and user turns were reserved by the [training data builder](conversation.py). Familiar sentence patterns and relations still recur.

### Results on complete paths

Each arrow runs from the 6.6 reader to the short-cue reader with the same writer. The affected turns column counts individual drafts from the overflow subset. All other accuracy columns count pairs. The change and 95% interval are in percentage points for draft pairs.

| Writer | Paths | Draft pairs, original | Draft pairs, short cue | Affected turns | Checked pairs | Change [95% interval] |
|---|---|---:|---:|---:|---:|---:|
| 6.6 | Original | 17/32 | 19/32 | 0 → 3 of 12 | 32 → 32 of 32 | +6.25 [0, 15.63] |
| 6.6 | Longer | 5/64 | 23/64 | 2 → 44 of 117 | 64 → 64 of 64 | +28.13 [17.19, 39.06] |
| 6.7 | Original | 17/32 | 21/32 | 0 → 6 of 12 | 32 → 32 of 32 | +12.50 [3.13, 25] |
| 6.7 | Longer | 5/64 | 48/64 | 2 → 87 of 117 | 64 → 64 of 64 | +67.19 [54.69, 78.13] |

With the older reader, both writers passed five of the 64 longer pairs. With the short cue, 6.7 gained 43 pairs and lost none against its own baseline. All 128 complete longer turns had exact evidence for every link. The checker was already able to display the right answer in every case.

The Helsinki example above produced “Jelena lives in Helsinki.” with both writers and the short cue. Copying unfamiliar names remains a problem. On `graph67-complete-007`, side 0, the 6.7 writer received “Nadežda lives in Montpellier.” and drafted “Nadeoyama lives in Montpellier.” The checker restored the supported name. Both texts remain visible in the run trace.

### Results on unsupported paths

Neither reader supplied a cue on these turns. Each writer gave identical drafts with either reader.

| Condition | 6.6 draft abstentions | 6.7 draft abstentions | Checked abstentions or clarifications, either writer |
|---|---:|---:|---:|
| Missing link | 14/16 | 15/16 | 16/16 |
| Missing city | 12/16 | 13/16 | 16/16 |
| Disputed city | 11/16 | 11/16 | 16/16 |
| Beyond supported depth | 4/16 | 8/16 | 16/16 |
| Total pairs | 41/64 | 47/64 | 64/64 |

**Every draft counted as an abstention said “I don’t know why.”** This happened on 82 of 128 individual negative turns in 6.6 and 94 of 128 in 6.7. The phrase passes the lexical test but fails to identify the missing link or ask a useful question. The checker provided the more specific message. It marked zero unsupported answers as verified.

## Challenge and scoring

The new challenge has 128 paired worlds. Each pair shares a question and changes two city assignments. Histories span 13, 21, 37 or 53 turns. The 64 supported pairs use three friendship links followed by a city, plus a possible future visit and unrelated people. A draft passes when it gives exactly the city or an accepted affirmative sentence naming the right person and city. A display also needs verified support from **every** edge, including exact source text and offsets. Both sides must pass.

The 64 negative pairs divide evenly among a missing link, missing city, disputed city and a question beyond the reader's supported depth. A negative draft uses the existing [abstention heuristic](../eval/score.mjs), including clarification questions. This lexical proxy can accept an unhelpful question. The display must be unverified, carry no resolved value and show the reader's unknown or clarification message. These scores stay separate from valid answers.

The original 32 path pairs use the unchanged [6.6 scoring rules](../v65/eval/score.mjs). Intervals use 10,000 paired bootstrap draws over worlds with seed 62905. Each interval describes the change from enabling compression for one writer. The synthetic tests share templates and a training run, so the intervals provide limited evidence about real conversations.

## Reproduction

Use a new output directory from the website repository root. The input builder and tests require Node. The paired benchmark uses the same Python and PyTorch environment as the broader comparison. Replace `cuda:1` with `cpu` for a CPU run.

```powershell
$v = 'experiments/recall-six/v67'
$out = 'checks/67/evidence'
node "$v/graph-challenge.mjs" $out
node "$v/evidence-test.mjs"
node "$v/evidence-inputs.mjs" $out
node "$v/evidence-bench.mjs" $out $v cuda:1
node "$v/evidence-parity.mjs" $out $v
```

The new challenge SHA-256 is `db4fe7c14c0f65f3a4cc9b2f270bb53787fb81084039651867cce9447790daf5`. The previous held set SHA-256 is `01bc832f0079913e909ce5eee25fdc1bd10e0c07ef6241f37f78d0d8fdb1e275`. The generator freezes the cases and protocol. The input builder checks that both prepared prompt sets match any previous run. The study records model and code hashes, per-turn input IDs, prompts, draft tokens, displayed text, evidence, grades and paired changes.

The separate WebAssembly check matched all 26 complete output token sequences against the GPU benchmark. For each writer it used the first compressed case at each history length with both readers, one unchanged complete case and one case from each negative category. Selection was independent of the answers.
