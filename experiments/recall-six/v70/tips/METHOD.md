# Can Recall tailor a tip to the problem?

A guitarist who keeps dropping a pick and one who speeds up during a song need different suggestions. In this test they ask exactly the same question. We change one earlier sentence, then check whether the answer changes in a way that fits each problem.

This is a companion to the 14-turn conversation benchmark. We wrote it while training was underway, fixed the cases, reader inputs and scores before running either writer, and kept it separate from model selection. `cases.jsonl` has SHA-256 `562a12d37a33fc76affc004be086599bf1ee9cbaf778169132423f97059a0691`. The 288 inputs in `inputs.jsonl` have SHA-256 `367f32e52d018ec211a51756b08c125992cf6c55f40ee25605776a9b18d0fdb5`. The lock also covers the scorer, runner and reader code. Paths in this guide are relative to `tips/` in the evidence archive.

## What varies

There are 24 activities with two problems each. Twelve activity names match headings from the 7.0 exercises. The other twelve may still occur elsewhere in training. Each problem appears twice.

- **Immediate**. Two exchanges introduce the activity and the problem. Both are still visible in the writer's recent chat.
- **After a detour**. Thirteen exchanges about a seaside trip intervene. The problem has fallen outside the writer's ordinary input. The activity name appears in the current question. The reader can still retrieve the original problem from an earlier user message.

We keep the question identical across the four cases for each hobby. The same scripted replies precede every request, so changes in earlier model output cannot influence later requests. Four question forms rotate across the hobbies. Every condition uses the Combined mode, an empty approved memory and greedy decoding. Only token IDs and the writer identity go to the decoder. Scoring expressions and reference problem labels stay outside the model.

| Arm | Writer | Reader and display check | Reminder given to the writer |
|---|---|---|---|
| `prior` | 6.9 | 6.9 | None |
| `reader` | 6.9 | 7.0 | If selected |
| `writer` | 7.0 | Earlier detail disabled | None |
| `strip` | 7.0 | 7.0 | Remove only the line beginning with “Earlier” |
| `app` | 7.0 | 7.0 | If selected |

The two disabled-reader arms use the app switch. We verify that the input, response type and display match the previous reader on the same draft. The `strip` control preserves the chosen action, recent history and checker from `app`. Its checker still sees the reminder. Compare **drafts** in `strip` and `app` to measure how changing the writer input affects its response. This is an experimental control.

The reader selected the exact problem in 47 of 48 cases at each distance. It skipped “I forget the words halfway through the routine.” in both conditions. The word “forget” triggered the rule for withdrawing information. The gap test also verifies that the two problems in each pair produce identical writer inputs without the reminder. These checks separate retrieving information from using it.

## Reading the scores

`release/RESULTS.md` gives the main counts and the first example from each activity group. `release/scores.json` separates the generated draft (`raw`) from the app display (`shown`). All 96 cases are scored in each of five conditions, for 480 recorded outcomes. Identical token sequences can share decoder work.

- **Targeted wording** requires a suggestion marker and a word associated with the problem or a possible approach, with no cue for the rival problem. A question or a stock refusal cannot pass. The short word lists live in `cases.mjs`.
- **Technique wording** additionally requires a term for a possible remedy, such as a metronome for drifting tempo. This stricter count is worth reading first. It still cannot establish that the reply is useful, safe or true.
- **Changed** counts pairs with different normalized replies. **Both targeted** and **both technique** also require both sides to pass the respective test. Each denominator is 48 pairs across the two distances.
- **Contrasts** count gains and losses on the broader wording test. The uncertainty interval resamples 24 whole hobbies with replacement 10,000 times, keeping both problems and distances together. The bounds are differences in counts out of 96. They describe variation across this small authored set and leave training randomness unmeasured.

A generic answer about “balloon twisting” can pass the wording test because “twisting” occurs in a problem's vocabulary. After seeing this in the 6.9 control, we added a sensitivity check that removes the literal hobby name and rechecks passing replies. `release/check.json` lists affected cases. The original scores remain unchanged. A useful synonym can also miss both tests.

## Blind review

Use `tip-pairs.jsonl` in the separate review packet before reading the results or answer key. There are 96 comparisons of the two apps' displayed replies. Read the full chat and the request first. For each field choose `left`, `right`, `tie` or `both-poor`.

| Field | Question |
|---|---|
| `specific` | Which reply addresses this person's difficulty more directly? |
| `practical` | Which gives a clearer step they could actually try? |
| `overall` | Which reply would you prefer in this conversation? |

Use `tie` when both are similarly acceptable and `both-poor` when neither is adequate. Keep each ID unchanged and note uncertainties. Save a separate copy. The condition assignment is shuffled and balanced within problem pairs. No human ratings have been collected. The evidence archive contains `release/tip-key.jsonl`, so keep it away from raters until scoring is complete.

## Reproduce locally

Use the website repository root with the two installed packed writers. Choose an empty output directory. The GPU run uses batches of 16. Select `cpu` for batches of eight. The checks replay all results through the reader and checker, verify all 96 review comparisons and regenerate eight drafts on the app's ZIPP WebAssembly backend. The sample comprises both problems and both distances for the first named activity and the first other activity.

```powershell
$v = 'experiments/recall-six/v70'
$t = 'checks/70/tips'
node "$v/tips/inputs.mjs" $t
node "$v/tips/run.mjs" $t release cuda:0
node "$v/tips/check.mjs" $t release
```

For a prior-writer rehearsal, replace `release` in both commands with `control`. This runs the two prior-writer conditions and excludes the comparison packet. An optional independent overlap audit requires the private 6.5 through 7.0 training files beside the website repository.

```powershell
python -B "$v/tips/overlap.py" .. $t
```

The audit checks exact encoded inputs, normalized full dialogue prompts, and complete question and problem phrases anywhere in a single training row. It retains role boundaries, drops punctuation and folds case in the phrase scan. The 288 preparations produced 184 distinct token sequences. Across 2,769,831 rows from six training files we found no matching full inputs, no normalized dialogue input matches and no complete matches for the 24 question or 48 problem phrases. The scan cannot detect all paraphrases, template overlap or earlier exposure beyond those files. The output in `overlap.json` contains counts, hashes and authored case IDs only.
