# When should Recall ask?

[Try Recall](https://neuralautomata.com/experiments/recall/) · [SoftN](https://neuralautomata.com/softn/#recall) · [Summary](clarifications.csv) · [Individual dialogues](clarification-trials.csv)

Imagine a neighbour says Linh lives in Graz and a friend says she lives in Bruges. Which city should an assistant remember? This test checks whether Recall asks for help and remembers the reply.

## Results

Recall asked for clarification and identified both reporters in all 512 disagreements. It asked no unnecessary questions in 768 first reports and agreements. All 256 “I’m not sure” replies left the dispute open. After reloading, Recall could still present both options for each unresolved fact.

| Check after clarification | Result |
| --- | ---: |
| Correct immediately | 512 / 512 |
| Correct after saving and reloading | 512 / 512 |
| Correct after later reports | 512 / 512 |
| Always keep the latest report, for comparison | 256 / 512 |
| Correct after 50% erasure and repair | 500 / 512 |
| Unavailable after 50% erasure and repair | 12 / 512 |
| Unavailable after complete erasure and repair | 512 / 512 |

The 12 missing answers after partial damage were explicit refusals. No rejected claim resurfaced. Across the clean sessions, all 768 checks on other facts also succeeded.

## Design

The [probe](clarify-probe.mjs) sends text through the dialogue handler using the portable seed 71 Recall 4 network. Weights stay fixed. A seeded generator (721390) builds all answer keys before the first prediction. Only the fictional statements, questions and simulated human replies enter the conversation. The generator never uses a predicted answer to decide which report to confirm.

The 256 scripted conversations use eight fictional people, eight reporters, 32 values and four topics. These combinations are separate from the training stories and the lab that fits a confidence estimate. They draw on the supported grammar. Each person has one current city, job, preference and pet name in this exercise. Real people can have several pets or like more than one thing, so a second value alone need not signal a disagreement in other settings.

Each conversation includes two disputed facts. Half ask about two attributes of one person. The others ask about a single attribute of two people. The script varies which question comes first, the order of the correct claim, the spelling assignments and the wording. Each topic is disputed 128 times. Across the 512 disputes, 192 answers confirm the first claim, 192 the second and 128 supply a third value. Four reply styles occur 128 times each.

* Give the desired value alone.
* Pick the first or second option by position.
* Correct the statement by name, choosing one of the two options.
* Supply a new value that neither source reported.

For each pair, the script checks one report against an earlier matching report, then introduces two independent disagreements. It declines to resolve the second one, checks an unrelated fact, asks for a missing detail and round-trips the session through JSON. It asks about each dispute in turn and supplies the assigned reply. It reloads the corrected session, repeats the questions and introduces two late reports. One repeats an obsolete claim, and the other confirms the current fact. When the user supplied a third value, that confirmation comes from another reporter.

The last-arrival comparison grants perfect parsing and the same resolved human replies to a rule that always accepts the newest report. The rule necessarily gets half of the late answers right because the script balances correct and stale reports. Its score measures that design choice. It is not a separately trained model or an estimate of real-world disagreement frequency.

The final state forks into two independent damage runs. One erases half the positions at random and the other erases every position. Both use the same mask seed (episode number plus one), run explicit repair, then ask about the two corrected facts. One dialogue contributes two correlated outcomes for each damage level.

## Reading the files

The first summary row pools all 256 dialogues. The other 32 rows each group eight dialogues by first topic, layout and first reply style. Counts refer to the respective test opportunities in each row. Trial rows identify the generator index, layout, subjects, answers, late reports, final reads and mask seed. The source script reconstructs the rest.

* `asked` counts replies to a conflicting report that present two choices and ask a question. `correct_sources` separately checks both values and both reporters in statement order.
* `controls` counts one agreement and two first reports per conversation. `false_prompts` counts spurious pairs of choices on those entries. `single_correct` and `agreement_correct` check the answers to direct questions after them.
* `uncertainty_preserved` checks that a non-answer leaves both candidates in play. `reopened` checks that a fresh question after reload presents the dispute and the same two claims.
* `resolved`, `reloaded` and `late_kept` count exact answers directly after clarification, after another reload and after late reports. `late_prompted` counts any renewed request for a decision on the late report. `arrival_correct` is the last-arrival control.
* `unknown_correct` checks a missing book title. `unrelated_correct` checks three unrelated reads in each conversation.
* `scatter_correct` counts exact answers after 50% damage. `scatter_unavailable` counts explicit refusals. `full_unavailable` counts refusals after 100% damage.

## Reproduce

From the checkout or extracted kit, use Node 24.

```sh
node experiments/conversation/clarify-probe.mjs
```

The script first checks unmarked disagreements, explicit changes, reversion to an earlier value and persistence after reloading. Those regressions are outside the 256 measured conversations. By default it compares the recorded files byte for byte after normalising line endings. Append `--write` only to replace both tables intentionally. Timing covers message handling, excluding setup, explicit saves and loads, rendering, damage and repair. Serialized JSON sizes include labels and vector text. Both measures are separate from the tensor budgets and single-token CPU measurements in the [base benchmark](README.md).

## Limits

An explicit reply supplies the desired answer. Recall cannot tell which reporter is truthful from the conflict alone. The prompt policy is engineered and the network decodes stored values. This exercise does not test unrestricted conversation, unseen grammars, learning credibility from text or deciding when a later contradictory report should override an explicit correction. A genuinely newer fact needs a new correction.
