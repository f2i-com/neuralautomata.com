# Recall 6 · Where did the answer go?

**Local study, 1 January 2027** · [Run the app](PLAYER.md) · [Protocol](eval/README.md) · Recorded estimates (`eval/study/results.json`) · Raw rows (`eval/study/main.jsonl`)

The system could find a fact, follow a relationship and still fail to say the answer. On 75 post-reset relationship pairs, the combined system found the correct paths for all 150 questions. The frozen writer answered both versions correctly in **1 of 75 pairs**. Direct memory alone passed **0 of 75**. The difference was **+1.33 percentage points** with a paired 95% interval of **0 to +4.00**. The predeclared threshold required a lower limit above zero. The result is inconclusive. Keep A as the default.

One recorded example explains the gap. The writer saw “Boyd Tran is friends with Arlo. Arlo has a dog.” Asked which pet Boyd Tran’s friend had, it wrote “It belongs to Arlo.” The checker displayed “Arlo has a dog.” The raw reply missed the pet even though both supporting facts were in its prompt. See trial `main/full-reset-071-0/D/0`.

## What changed when memory changed?

In the offline demo (`dev/before-after.json`), the user approved Mira’s friendship with Leo and Leo’s home in Perth. Asked “Where does Mira’s friend live?”, D wrote “It is in Perth.” The checked answer was “Leo lives in Perth.” After the user corrected Perth to Hobart, approved the replacement and started a new chat, the same question gave the following results.

| Mode | Actual generation | Evidence and checked result |
| --- | --- | --- |
| A · Transformer | Mira’s friend lives in the city of Ravenswood. | Evidence unavailable |
| B · Memory | Mira’s friend lives in the city of Ravenswood. | Direct reads cannot follow the hidden friendship |
| C · Graph | Mira’s friend lives in the city of Ravenswood. | “I don’t know. Missing friend for Mira.” |
| D · Combined | It is in Hobart. | “Leo lives in Hobart.” |

The path was **Mira → friend → Leo → city → Hobart**. Both reads ranked first, at cell 43 revision 1 and cell 254 revision 2. The checker gave a literal statement from the evidence. A different answer to a direct question about Leo is possible in B. This example was for development and was excluded from the holdout.

## Study design

One 49,750,400-parameter writer trained from scratch supplied every generation. The earlier 500 million figure describes training targets. Recall Chat’s published 11/60 fresh pairs and 19/24 service pairs remain historical. Shared words also scored 19/24 on that service set. No earlier evaluation conversations were reconstructed.

The new generator created 600 synthetic worlds in six families. Each world supplied two versions of one question with a changed correct answer. Mode order rotated and then ran in reverse. Both versions had to pass. The 100 intent pairs were set aside for human review. The other 500 pairs form the factual comparison. The 75 hidden relationship pairs were the sole primary test. All other contrasts are exploratory.

Each mode had the same complete visible suffix, capped at 12 exchanges and 160 input tokens including roles. Up to 48 were reserved for complete evidence. The same tokenizer and initial cache state were used throughout. The greedy writer masked IDs 0, 1, 2 and 4, stopped on 3 and had at most 96 choices. Separate candidate scoring used every logit and mean loss over reply tokens including the end marker. A tie failed. Gold alternatives never entered free generation. Intervals resample whole worlds 10,000 times, keeping sides, modes and repeated seeds together.

## Three ways to score an answer

| Mode | Raw passes / 500 | If all ambiguous pass | Strict candidate wins / 500 | Checked passes / 500 | Raw correct sides / 1,000 |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | 4 | 13 | 77 | Unavailable | 90 |
| B | 8 | 19 | 94 | 25 | 100 |
| C | 67 | 129 | 164 | 400 | 165 |
| D | 72 | 139 | 236 | 500 | 177 |

All 1,000 factual sides per mode produced text. The last column also measures accuracy among answered cases. The raw grader allows clear short answers. The stricter display verifier accepted only 9 of D’s 1,000 drafts verbatim. It rendered 991 from evidence. Checked scores therefore measure a bounded, rule-based system. They do not establish general conversational ability.

| Factual family, 100 pairs each | A raw | B raw | C raw | D raw | D candidate wins | D checked |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Correction and negation | 4 | 4 | 67 | 67 | 55 | 100 |
| Loan role reversal | 0 | 0 | 0 | 0 | 61 | 100 |
| Implicit references | 0 | 0 | 0 | 0 | 32 | 100 |
| Visible relationships | 0 | 0 | 0 | 0 | 16 | 100 |
| Approved facts after reset | 0 | 4 | 0 | 5 | 72 | 100 |

**Where access helped.** On the 25 direct reset pairs, B passed 4 and A passed 0, a +16-point difference [4, 32]. Across all 100 reset worlds D gained 5 points over C [1, 10]. With all links visible, C and A both passed zero raw pairs, although C gained 13 points in candidate ranking [6, 21]. The overall raw interaction (D − B) − (C − A) was +0.20 points [0, 0.60].

**Where generation failed.** On the primary task D ranked the right candidate on both sides of 55/75 pairs against B’s 0/75, a +73.33-point difference [62.67, 82.67]. D’s checked answers passed 75/75. B had no complete path. The strict raw analysis treats 19 ambiguous D replies out of 150 as failures. Even crediting all of them raises D to only 4/75. A separate sampled check (`eval/study/sampling/results.json`) completed 900 replies with seeds 17, 29 and 43, temperature 0.88 and top-p 0.92. D passed 1/225 world-seed pairs against B’s 0/225, +0.44 points [0, 1.33]. The 61 pending replies stay unresolved.

**What the controls rule out.** A simple key-value map with the same planner and approvals matched the grid on 100 reset pairs, with 5 raw, 72 ranked and 100 checked passes. There is no measured grid advantage here. Removing approved replicas while retaining metadata reduced both B and D to zero reset passes. Gold plans and gold evidence left D’s raw score at 72/500. Reversing evidence order gave 5/200 raw and 86/200 ranked, versus 5 and 88 in the corresponding original conditions. Full-window A scored 4/500 raw and 78/500 ranked. Without history, raw scores were 0, 6, 0 and 7 for A through D. Visible first, last, most frequent and word-overlap baselines passed 53, 0, 53 and 100 pairs. They can exploit wording and abstain when no candidate is visible.

## Failure checks and independent review

All 19,080 records completed, comprising 4,800 main, 4,800 reverse, 9,400 controls, 48 stress and 32 open turns. There were no generation errors or missing replies. Isolation checks (`eval/study/audit.json`) found zero differences on 4,800 reversals and 400 hidden swaps. No stale or unsupported checked claims were flagged in the 14,200 scripted main and control records. These flags cover recognisable explicit claims. They cannot catch every unsupported phrase.

- The proposal reader in each memory mode found 1,180/1,180 scripted additions or changes, with 1,180/1,180 precision. B retrieved 50/50 required direct reads at rank one. D retrieved 380/380. D’s diagnostic plans and ordered paths matched 1,000/1,000 factual sides. It produced 177 strict successes, 145 pending replies and 678 generation failures. None of 400 correction opportunities in D yielded a stale checked answer.
- The separate stress suite exposed a failure. Raw refusal scored 0/12 in all modes. B refused or clarified 9/12, with 3 unavailable. C and D each managed 11/12. A has no check. After “Rene lives in Cairo.” and “Gina heard that Rene lives in York.”, C and D incorrectly verified Cairo. The final app asks “Which city for Rene should I use, Cairo or York?” The replay (`eval/study/runtime-recheck.json`) changed only those two stress rows. Fresh generation (`eval/post-study/regression.jsonl`) still said “It is in York.” The fix improves the guard. The frozen scores above remain unchanged.
- In 12 development probes (`dev/weekday.jsonl`), A reproduced all four reported raw replies, including “It’s Friday.” for “It is not Friday but Monday.” C’s checked response gave Monday. Moving the statements into an earlier turn with a neutral reply gave A the right day on all four. With history off A returned “The day is nowhere to be.” in all four. These probes and their paraphrases were excluded from scored worlds.
- Human ratings are pending. The shuffled factual (`eval/study/factual-ratings.csv`), action (`eval/study/action-ratings.csv`) and conversation (`eval/study/conversation-ratings.csv`) sheets contain 866, 3,600 and 64 items respectively. Keep the key separate. The 32 open turns let model replies diverge. Do not pool them with scripted trials. The final action keyword alone can solve the intent fixtures. No independent human challenge has been run.

## The learned selector

Two matched 168,641-parameter selectors learned from 8,000 synthetic training pairs and 800 development pairs. Each used three matched seeds, the same batches and 2,500 updates. Adding a supporting-turn loss at weight 0.5 improved exact evidence selection from 10.97% to 34.03%, **+23.06 points [20.25, 25.86]**. Precision rose from 43.42% to 58.41% while recall fell from 65.88% to 63.96%.

Downstream raw success went from 82/1,500 to 100/1,500, **+1.20 points [−0.20, 2.60]**. The selector’s own candidate ranking fell from 7.72% to 4.28%. All 10,800 generations completed. The six local exports agreed with Python on 7,200 decisions, with maximum logit discrepancy 0.00000263. [Full selector results](selector/README.md) include baselines and 2,421 pending ratings. The selector stays optional and outside the app.

## Interpretation and next test

The most promising next test is to train **the writer to express an already resolved fact**. Pair short grounded answers with wrong-subject, reversed-role and negated alternatives. Hold the retrieval system fixed and evaluate on new names and phrasings, with blind human review. Keep the existing writer as a control. The present grammar covers a limited set of English constructions. It can miss a reference, an indirect disagreement or a constraint, and the writer can ignore correctly identified instructions. The synthetic results give no estimate of general conversation quality.

[Run history and hashes](RUNS.md) · [Browser timings](PLAYER.md#timing-and-limits) · Local evidence archive (`recall-six-results.zip`)
