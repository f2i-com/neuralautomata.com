# Recall 6.9 results and reproducibility

## Findings

Both versions passed **487 of 500 factual pairs** on their drafts and all 500 after checking. The 95% interval for the paired change was −0.6 to +0.6 percentage points. The new writer gained one reference pair and lost a different one. Giving every unresolved draft the benefit of the doubt raises both totals to 491.

The 6.9 drafts passed 100 polarity, 100 role, 89 reference, 99 visible and 99 reset pairs, each out of 100. Factual results depended on the input. In the original controls, modes A and B each lost five pairs and C stayed level.

**What a checked pass means.** In one “What about Uma?” case the writer changed “Nice” to “Nouse”. The app showed “Uma lives in Nice.” using the supplied text. On another case, the older writer garbled Hope’s city and the newer one correctly wrote “Hope lives in York.” With the app reader, draft and checked totals were unchanged. The 250 span-bound replies on the 1,000 Combined turns matched what the earlier checker would have displayed for those drafts.

**The new writer accounted for most of the improvement on the new conversation contrasts.** Out of 128 pairs, 6.8 passed 52 on drafts. Changing only the writer raised that to 67. Changing only the reader raised it to 53. Together they reached 68. On checked answers those four totals were 54, 65, 57 and 69. Individually, 187 of 256 new displays met their cue, up from 158.

**Choosing an action was easier than carrying it out.** On 128 turns with a specific action target, the new app selected the requested action 106 times, up from 88. The policy predicted correctly on all 120 turns where it ran. The reader used the cue 98 times, changing the prior cue or action 26 times. Eight advice requests took a different path without a prediction. Across the 32 advice requests, only 16 reached the advice action and eight displayed replies passed. On Choice, the paired gain for drafts was 25 percentage points with an activity-level interval of +6.25 to +43.75. For displays it was +18.75 points with an interval of 0 to +37.5.

**Results on more open conversations changed little.** With each version reading its own past replies, social draft passes rose from 13 to 14 of 40. Displayed passes stayed at 12. With identical histories, displayed passes rose from 11 to 12. None of the 90 context statements triggered a displayed farewell. In 6.9, switching from common to independent histories changed 131 input sequences and 34 displays out of the 220 turns.

**Earlier challenges revealed regressions.** On 6.8 Space, the draft score rose from 0 to 23 pairs. Yet the writer asked questions on all 32 requests to pause in Echo, each using the same wording with a different history. The frozen app also missed nine 6.7 Interrupt pairs after users requested a question and declined advice. We report a separate display correction below.

The old 6.4 intent test fell from 92 to 86 displayed pairs. All seven newly failing individual turns received “Talk soon!” for a goodbye, a plausible answer missed by that grader. Other failures were genuine. For example, a draft answered a running question with “Play one short section slowly.” The checker replaced it with a running suggestion. All scores retain their original criteria.

## Study design

The primary question is whether the **writer** gets both sides of a factual change correct when given the original Combined inputs. Each of the 500 worlds has two versions. The user asks the same question after a detail changes. Both drafts must pass. A draft that the automatic grader leaves unresolved counts as a failure. We also report a ceiling that treats every unresolved draft as correct. Checked outputs are scored separately.

The first four rows keep the original reader across modes A–D. We then run D with the readers used in the app. The new reader can add an action cue and provide source spans for the checker. We record the input tokens, history, evidence, draft, action and displayed answer. Each writer sees the same tokens for the same reader on fixed inputs. The evidence stays identical between readers in those comparisons.

| Column | Reader and display | Writer |
|---|---|---|
| Previous | Released 6.8, including final preference and missing-detail checks | 6.8 |
| Writer only | Released 6.8 | 6.9 |
| Reader only | 6.9 | 6.8 |
| Both | 6.9 | 6.9 |
| Guard off | 6.8 preparation with 6.5 display checks | 6.9 |

The two conversation runs start from the same 88 scripts. In **Same history**, all arms get the same earlier 6.5 Compact replies. In **Own history**, each gets its own displayed replies as the conversation unfolds. The 90 context statements have no answer target. We grade the other 130 turns separately. A social pass here needs topical wording, enough content and a fresh word. Even a sensible short answer can miss that mark.

The primary comparison uses 10,000 paired bootstrap draws over the 500 worlds, seed 62905. Intervals are the 2.5th and 97.5th percentiles. The other comparisons are exploratory. The training run used one seed. Reused prompts and common templates can reduce the amount of independent evidence.

## New conversation challenge

We froze 256 final turns before training, with SHA-256 `94196514332b6ce834191f4f70e9fecb9195f6b2daec4e5518fc1bdd9ac949f4`. The automatic grader has SHA-256 `127f5e358494a878b6d759e196c1e296976f157bb942ac52b77ce742daaf8c05`. Each family tests 16 activities in two histories. For each history we change the user's last message in two ways. To earn a pair, both replies must meet the cue below, avoid verbatim assistant echoes and avoid unrequested sign-offs.

| Family | Difference between the two requests | Automatic check |
|---|---|---|
| Reaction | Success or setback | Uses a matching emotional cue and none from the opposing list |
| Choice | A tip or a question about an activity | One short topical suggestion without a question, or one topical question without advice |
| Boundary | Listen quietly or say goodbye | Short support without advice or questions, or a closing without a question |
| Direction | Keep the topic or return to another activity | Names the chosen activity without a rival cue and asks at most one question |

The brief histories contain one or two exchanges. The extended ones add two earlier turns with familiar stock replies, sometimes awkward in context. This tests sensitivity to extra history. It is a scripted stress test. The same activity, both histories and both sides stay together in the 16-activity bootstrap for each family, reported in `pairedActivities`.

Only Choice and Boundary have four unambiguous routing targets. We report the policy's prediction (`suggest` means advice), whether the reader accepted a cue and the action finally selected. An explicit instruction can override a policy prediction. Correct routing alone says nothing about the usefulness of a suggestion.

We measure distinct normalized replies, three-word openings, exact echoes of previous assistant turns and repeated wording across the entire challenge. A near echo needs at least four words and Dice similarity of at least 0.75 between sets of adjacent word pairs. The history comparison checks how often an identical last message gets a different answer when the two earlier turns are present. More distinct messages can come from substituting a topic into an otherwise repeated sentence.

| New challenge, 256 turns | Previous | Writer only | Reader only | Both |
|---|---:|---:|---:|---:|
| Draft pairs passed out of 128 | 52 | 67 | 53 | 68 |
| Checked pairs passed out of 128 | 54 | 65 | 57 | 69 |
| Distinct checked replies | 88 | 117 | 91 | 114 |
| Exact assistant echoes | 5 | 1 | 5 | 1 |

The number of distinct three-word openings went from 39 to 48, and near echoes dropped from five to two. The most common checked reply in 6.9, “Talk soon. Bye!”, appeared 20 times. The Boundary family had just eight distinct checked replies for 64 final turns, the same count as 6.8.

The 6.9 app gave the same display on 86 of the 128 matched final messages when history grew longer. In two cases a miss became a pass, and in three a pass became a miss. The inserted stock replies rarely matched what the app would otherwise say. There were no exact such matches for the new app. These examples cannot establish that the writer actively notices and avoids repeating itself.

## Full scorecard

Each cell lists successful **draft / checked** pairs or turns, out of the count in the third column. A dash indicates that this comparison does not apply. Mode A has no checker.

| Suite | Task | Count | Previous | Writer only | Reader only | Both | Guard off |
|---|---|---:|---:|---:|---:|---:|---:|
| Original | A | 500 pairs | 141 / – | 136 / – | – | – | – |
| Original | B | 500 pairs | 166 / 25 | 161 / 25 | – | – | – |
| Original | C | 500 pairs | 388 / 400 | 388 / 400 | – | – | – |
| Original | D | 500 pairs | 487 / 500 | 487 / 500 | – | – | – |
| App D | D | 500 pairs | 487 / 500 | 487 / 500 | 487 / 500 | 487 / 500 | – |
| 6.4 | names | 100 pairs | 95 / 100 | 94 / 100 | 95 / 100 | 94 / 100 | – |
| 6.4 | wording | 100 pairs | 86 / 71 | 85 / 71 | 86 / 71 | 85 / 71 | – |
| 6.4 | intent | 100 pairs | 63 / 92 | 51 / 85 | 54 / 92 | 47 / 86 | – |
| 6.4 | reasoning | 100 pairs | 94 / 100 | 93 / 100 | 94 / 100 | 93 / 100 | – |
| 6.4 | narrative | 100 pairs | 77 / 100 | 78 / 100 | 77 / 100 | 78 / 100 | – |
| 6.5 | binding | 32 pairs | 22 / 32 | 22 / 32 | 22 / 32 | 22 / 32 | – |
| 6.5 | ambiguity | 32 pairs | 2 / 32 | 3 / 32 | 2 / 32 | 3 / 32 | – |
| 6.5 | social | 32 pairs | 30 / 32 | 30 / 32 | 25 / 32 | 29 / 32 | – |
| 6.5 | retention | 32 pairs | 32 / 32 | 32 / 32 | 32 / 32 | 32 / 32 | – |
| 6.6 | farewell | 32 pairs | 24 / 32 | 22 / 22 | 24 / 32 | 22 / 22 | – |
| 6.6 | request | 32 pairs | 29 / 29 | 26 / 31 | 11 / 30 | 21 / 31 | – |
| 6.6 | rephrase | 32 pairs | 26 / 27 | 26 / 27 | 26 / 27 | 26 / 27 | – |
| 6.6 | path | 32 pairs | 24 / 32 | 24 / 32 | 24 / 32 | 24 / 32 | – |
| 6.7 | pivot | 32 pairs | 30 / 32 | 30 / 32 | 30 / 32 | 30 / 32 | – |
| 6.7 | callback | 32 pairs | 32 / 32 | 32 / 32 | 32 / 32 | 32 / 32 | – |
| 6.7 | interrupt | 32 pairs | 32 / 32 | 23 / 23 | 32 / 32 | 23 / 23 | – |
| 6.7 | ending | 32 pairs | 29 / 31 | 32 / 32 | 29 / 31 | 32 / 32 | – |
| 6.8 | mood | 32 pairs | 32 / 32 | 29 / 29 | 32 / 32 | 27 / 27 | – |
| 6.8 | change | 32 pairs | 31 / 31 | 28 / 28 | 31 / 31 | 28 / 28 | – |
| 6.8 | space | 32 pairs | 0 / 28 | 23 / 29 | 0 / 28 | 23 / 29 | – |
| 6.8 | echo | 32 pairs | 32 / 32 | 0 / 0 | 32 / 32 | 0 / 0 | – |
| 6.9 | reaction | 32 pairs | 7 / 8 | 14 / 13 | 6 / 8 | 11 / 13 | – |
| 6.9 | choice | 32 pairs | 1 / 2 | 9 / 8 | 2 / 4 | 9 / 8 | – |
| 6.9 | boundary | 32 pairs | 32 / 32 | 28 / 28 | 32 / 32 | 32 / 32 | – |
| 6.9 | direction | 32 pairs | 12 / 12 | 16 / 16 | 13 / 13 | 16 / 16 | – |
| Same history | social | 40 turns | 12 / 11 | 13 / 11 | 11 / 10 | 14 / 12 | 13 / 11 |
| Same history | control | 24 turns | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 |
| Same history | novel | 48 turns | 44 / 36 | 44 / 36 | 44 / 36 | 44 / 36 | 44 / 36 |
| Same history | long | 18 turns | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 |
| Own history | social | 40 turns | 13 / 12 | 13 / 13 | 13 / 12 | 14 / 12 | 13 / 13 |
| Own history | control | 24 turns | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 |
| Own history | novel | 48 turns | 44 / 36 | 44 / 36 | 44 / 36 | 44 / 36 | 44 / 36 |
| Own history | long | 18 turns | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 |

## Display corrections after the study

The scorecard above preserves the locked reader. After reviewing errors, we replayed all 3,720 app turns using the additional display checks in `review.mjs` (SHA-256 `eebd222f89074b9874e69bcd4509e9cf17b69c7e0438b6e8c004f8e5ee8af1cc`). This replay directly addresses failures seen in the study. A fresh independent test is needed to measure generalization.

| Family | Frozen draft pairs | Frozen checked pairs | Reviewed app pairs |
|---|---:|---:|---:|
| 6.8 Echo | 0 / 32 | 0 / 32 | 32 / 32 |
| 6.7 Interrupt | 23 / 32 | 23 / 32 | 32 / 32 |

The pause check replaced a question with a short acknowledgment on 32 turns. The second check honored nine requests to ask about a subject without offering advice. Seven more turns changed the recorded origin while keeping the displayed text. All other outputs, including both rollouts and the entire 6.9 challenge, were unchanged. No input IDs or drafts changed anywhere in the replay. The additional possessive correction did not trigger in these suites.

## Human review

No human ratings have been collected. The automatic checks cannot decide whether a response is natural, empathetic or practically useful. Readers can inspect the draft and checked reply for every case. The study generates 2,400 individual blind forms in `blind.jsonl` with a separate `private-key.jsonl`.

For a direct comparison, give each reviewer a copy of `social-pairs.jsonl` and keep `social-key.jsonl` separate. The sheet covers 256 previous contrasts, 256 new contrasts and 40 open conversation turns with matched histories. Left and right are randomized with 276 cases per side for the new app. Assess relevance to the request, use of earlier context, freedom from repetition and overall preference. For each field choose `left`, `right`, `tie` or `both-poor`. Keep IDs and text unchanged. After independent reviews, run `node "$v/eval/ratings.mjs" "$o" first.jsonl second.jsonl` to check completeness, count outcomes by family and measure unadjusted agreement.

## Audit

All 23,320 main rows and 272 CPU smoke rows completed with zero stale replies, overflows, generation failures or incorrect verified answers flagged by the graders. We reproduced all 7,464 comparable archived 6.8 rows. Turning off both new reader interventions matched the previous reader on 7,440 comparisons using the two writers' drafts. On 25 sampled prompts, including one shortened path and all new conversational families, the installed WASM decoder produced identical tokens, text and stop status to the PyTorch run.

The overlap check covered 5,707 distinct input token sequences, including topic, copy and span probes. None matched a full dialogue prompt exactly or after normalization in the 6.6–6.9 training data or the development set. Masking likely names and places produced 4, 63, 287 and 287 matches in the respective training files. The 6.9 training and development files shared one normalized complete prompt and zero exact ones.

None of the new final user turns matched an audited dialogue utterance after normalization, including after stripping a leading cue. No final question of at least four normalized words was found verbatim in the sampled prose. Of the action classifier’s 33,200 training examples, none matched an audited user question or user history turn literally or after normalization. These checks cannot rule out shared patterns or similar text in earlier sources.

## Reproduce

We used the final export at step 1,948, SHA-256 `875f350b0ed4647d6620e440476f229f3b4693bb6d04b19e567de39cd3f34b86`. Held-out performance did not select a checkpoint. The main run used Python 3.11.6, PyTorch 2.11.0+cu128, Node 24.19.0 and a GeForce RTX 5090. Decoding was greedy with TF32 disabled. The previous writer's cache used batches of 16 and the full run requested batches of 12.

Use fresh output folders from the site root. The study defaults to the installed 6.9 writer. For the pre-install export, add `--writer ../recall69-work/train/learned` to the benchmark commands. The decoder parity check uses the installed writer.

```powershell
$v = "experiments/recall-six/v69"
$o = "../recall69-work/eval/replay"
node "$v/benchmark.mjs" --smoke --device cpu --out "$o-smoke"
node "$v/eval/precompute.mjs" ../recall68-work/eval "$o-cache" cuda:1
node "$v/benchmark.mjs" --full --device cuda:1 --batch 12 --cache "$o-cache" --out "$o"
node "$v/eval/audit.mjs" "$o" ../recall68-work/eval
node "$v/eval/switches.mjs" "$o"
node "$v/eval/parity.mjs" "$o"
node "$v/eval/review.mjs" "$o" "$o-review"
python -B "$v/eval/check_data.py" ../recall69-work/data "$o" --history ../recall68-work/data ../recall67-work/data ../recall66-work/data --topics ../recall69-work/topics --copy ../recall69-work/copy --spans ../recall69-work/spans
```

Without the historical trace archive, skip precomputation, remove `--cache "$o-cache"` and omit the last argument of the audit command. The optional cache is tied to the previous model, input tokens, challenge, device, decoder and output hashes. The overlap check requires training files. Each auxiliary study flag expects its challenge and input files. Omit the flags to check just the main suites.

For a preflight on earlier inputs, use `node "$v/eval/protocol.mjs" "$o-frozen"` and `node "$v/eval/inputs.mjs" ../recall68-work/eval "$o-frozen"`. For the overlap command, replace the output argument with `"$o-frozen" --prior`. The study saves per-turn records, token IDs, raw replies, grades and summaries. The audit writes `tables.md`, `legacy-pairs.jsonl` and `audit.json` and checks evidence offsets, histories and model comparisons. Use `--resume` only on an interrupted study with unchanged inputs.
