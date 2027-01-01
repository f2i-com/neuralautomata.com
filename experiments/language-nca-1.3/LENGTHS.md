# Which verb should be read first?

**Language NCA 1.3 recovered all 452 archived cases where the verbs had to be reordered.** Language NCA 1.2 recovered none of those 452. Reversing the complete verb sequence worked in just 60. In a new test mixing active and passive phrases inside a single nest, 1.3 followed all four paths correctly in 491/500 worlds. Nine had the right verbs in the wrong order.

All 1.3 columns below use the final `varied-11` checkpoint. The earlier `syntax-11` checkpoint matched the final reader on the archived tests. On the additional mixed phrases, broader training moved the score from 493 to 491 of 500 single instructions and from 487 to 494 of 500 sequences of instructions. The [earlier counts](results/early-audit.json) and [earlier traces](results/early-audit-examples.json.gz) document that comparison.

For example, “Find the person helped by the person trusted by Vera” means to start at Vera, follow **trusts** and then **helps**. When several instructions appear in sequence, each phrase has to be resolved separately. Language NCA 1.3 learns word roles. A programmed traversal uses those roles to order the reads.

## Replay of the 1.2 results

All scores below require the complete path in each of four states, including a reroute and a missing link. The table compares the released 1.2 reader with the 1.3 reader and two controls that change only how the predicted 1.3 links are ordered.

| Archived questions | Cases | 1.2 | 1.3 | Flat | Reverse |
|---|---:|---:|---:|---:|---:|
| Active nesting | 1,000 | 1,000 | 1,000 | 1,000 | 102 |
| Ordered paraphrases | 1,000 | 1,000 | 1,000 | 1,000 | 102 |
| Ordered active steps | 500 | 500 | 500 | 500 | 51 |
| Ordered passive steps | 500 | 500 | 500 | 500 | 51 |
| Added neutral words | 372 | 372 | 372 | 372 | 13 |
| Added quoted verbs to ignore | 372 | 0 | 372 | 372 | 13 |
| Replaced verbs with alternative wording | 372 | 137 | 372 | 372 | 13 |
| Passive pairs requiring a reorder | 452 | 0 | 452 | 0 | 60 |

The first two rows each cover 100 questions at every depth of 3, 6, 12, 24 and 48 reads, at both 64 and 128 registered people. The remaining rows use the [original wording variations](eval/stress.py) at 128 people. The three wording interventions count only the 372 worlds where at least one change occurred. The other 128 retained the original wording. For the passive pairs, 48 of 500 questions already had the correct printed order because repeated verbs made the change invisible. All 392 cases where neither printed order nor its full reverse worked passed in 1.3.

The flat control matched 1.3 on the lexical variations and quoted distractors. Learned word roles therefore suffice on those examples. The difference on passive pairs comes from applying the traversal to those roles.

## Fresh mixed phrases

We generated 500 additional 128-person graphs. Each has three renderings. One uses only nested passives. One mixes active and passive clauses in the same phrase, with at least one of each. The third breaks that same mixed phrase into instructions of two to five links, with a potentially shorter last instruction. Each new instruction starts from the person just found.

| Fresh questions | Cases | 1.2 | 1.3 | Flat | Reverse |
|---|---:|---:|---:|---:|---:|
| All passive in one phrase | 500 | 41 | 500 | 47 | 500 |
| Mixed in one phrase | 500 | 86 | 491 | 87 | 77 |
| Mixed in several instructions | 500 | 105 | 494 | 106 | 71 |
| Single mixed phrase where both simple orders fail | 374 | 0 | 366 | 0 | 0 |
| Several instructions where both simple orders fail | 363 | 0 | 357 | 0 | 0 |

A complete reversal solves the all-passive case. The last two rows isolate instances where even knowing the correct verbs in printed order leaves the sequence unresolved. Those rows are subsets of the mixed rows above.

| Reads | Archived questions requiring reordering, 1.3 | Fresh mixed phrase, 1.3 | Fresh mixed instructions, 1.3 |
|---:|---:|---:|---:|
| 3 | 60/60 | 100/100 | 100/100 |
| 6 | 92/92 | 93/100 | 98/100 |
| 12 | 100/100 | 98/100 | 96/100 |
| 24 | 100/100 | 100/100 | 100/100 |
| 48 | 100/100 | 100/100 | 100/100 |

All 15 failed mixed questions had the right start, final field and collection of verbs, including repeats. Only the order differed. For example, the six-read mixed phrase at index 39 required **trusts → trusts → follows → helps → trusts → city**. The reader reached P18 correctly in three reads. It then asked whom P18 trusts instead of whom P18 helps. That report was missing, so it returned Unknown. The intended route led to Hobart. The nonmonotonic scores describe these particular samples. They do not imply that longer questions are easier.

## What a pass requires

A reader receives a question and name registry. It receives no operation count, graph, expected path or examples from other worlds. A plan is the start slot and ordered fields, including the final city. Each question is decoded once. The scorer follows successive names returned by the southeast cell of a widened, single-source 4 × 4 grid.

Each graph has four successive states. First the chain reaches its original city. Then the endpoint's city changes. A later edit sends an intermediate link to a different suffix ending at a third city. Finally one link is removed and the chain must stop at Unknown. The nonterminal people have decoy cities. An all-path pass requires the exact person, field, value and stopping point at every read in every state. An empty plan fails even on the missing branch.

The [length generator](eval/lengths.py) uses the original seven-tick write dynamics. It expands the person vocabulary and address planes for this single-source probe. All 54 small-grid channel updates matched the original cell implementation exactly. Every supplied reference plan also recovered the expected path at every state. These results apply to the research interface with up to 64 reads and 1,024 input tokens. The default interface uses six reads. The experiment tests a structured question reader and explicit traversal. It supplies the facts as typed writes.

## Reading the controls

The **flat** control reads the 1.3 decoder's predicted links in printed order. **Reverse** takes those same links in the opposite order. Both preserve the predicted start and target. They leave rejected plans empty. The JSON also records two privileged controls, `surface` and `reverse`, which receive the correct start, relevant verb identities and final field. Neither receives the intended order. These extra controls isolate order from lexical errors.

The 1.2 length and stress examples are historical diagnostics. They are familiar constructions. The additional worlds use the same synthetic vocabulary and graph generator with a separate seed range. Nested clauses this long are deliberate syntax tests. They give limited evidence about everyday language. Comparisons across phrasings and edits reuse worlds.

## Reproduction

Run `python -B -X utf8 -m eval.audit` in the 1.3 directory. The [scorer](eval/audit.py) verifies the archived input hashes and replays the original 1.2 readers. It checks length results by state, all original stress plan counts, the 372 changed examples and the 452 real reorderings against the archived reports. [Counts and hashes](results/audit.json) include exact plans, plan lengths, complete paths and final-answer-only scores by condition and depth. [Example traces](results/audit-examples.json.gz) show predicted plans and the four actual 1.3 paths for one example per condition and depth, preferring the first plan error where one occurs.
