# Does advice change with the problem?

We repeated the 7.0 advice test. A guitarist who drops a pick needs a different suggestion from one who speeds up during a song. Both ask the same question. In each of 24 activities we change one earlier user message, then test the two problems twice. Once the issue is recent. In the second version, 13 unrelated exchanges push it beyond the writer's ordinary context. All histories are scripted. Every condition uses mode D, an empty approved memory and greedy decoding.

The 96 cases are inherited regression tests. Activity headings and situations can appear in the new training material. We froze the 288 reader inputs and the scoring code before running the trained writer. The file hashes are `562a12d37a33fc76affc004be086599bf1ee9cbaf778169132423f97059a0691` for the cases and `daf06244738a860d73c5578fcd3af2d569b1370057775fc434c1c815dbe114dd` for the token inputs. The 7.1 reader selected the exact problem in 46 of 48 cases at each distance. A correct selection does not guarantee a useful suggestion.

| Condition | Writer | Reader and checks |
|---|---|---|
| prior | 7.0 | 7.0 |
| reader | 7.0 | 7.1 |
| writer | 7.1 | 7.0 |
| strip | 7.1 | 7.1 with only the added reminder line removed from the writer's input |
| app | 7.1 | 7.1 |

The original 7.0 reader has its own reminders. The strip control preserves the 7.1 action, recent history and checker. With the problem far away, removing this line makes the writer inputs identical for the two problems in a pair. We compare the raw drafts to measure the effect of the reminder.

## Reading the scores

`release/RESULTS.md` gives the main counts and the first example from each activity group. `release/scores.json` separates the generated draft (`raw`) from the app display (`shown`). All 96 cases are scored in each of five conditions, for 480 recorded outcomes. Identical token sequences can share decoder work.

- **Targeted wording** requires a suggestion marker and a word associated with the problem or a possible approach, with no cue for the rival problem. A question or a stock refusal cannot pass. The short word lists live in `../../v70/tips/cases.mjs`.
- **Technique wording** additionally requires a term for a possible remedy, such as a metronome for drifting tempo. This stricter count is worth reading first. It still cannot establish that the reply is useful, safe or true.
- **Changed** counts pairs with different normalized replies. **Both targeted** and **both technique** also require both sides to pass the respective test. Each denominator is 48 pairs across the two distances.
- **Contrasts** count gains and losses on the broader wording test. The uncertainty interval resamples 24 whole hobbies with replacement 10,000 times, keeping both problems and distances together. The bounds are differences in counts out of 96. They describe variation across this small authored set and leave training randomness unmeasured.

A generic answer about “balloon twisting” can pass the wording test because “twisting” occurs in a problem's vocabulary. After seeing this in the 6.9 control, we added a sensitivity check that removes the literal hobby name and rechecks passing replies. `release/check.json` lists affected cases. The original scores remain unchanged. A useful synonym can also miss both tests.

## Exposure checks

The 288 preparations contained 168 distinct token inputs. We scanned 5,752,544 training rows from 6.5 through 7.1 and found zero exact or normalized dialogue inputs matching these cases. None contained a complete question or problem phrase after normalization. The activity names and similar phrases can still appear in training.

## Reproduce

From the site root, set `$v` and `$d` as in [the main guide](../REPRODUCE.md). Use a new folder under the work root. To check earlier data and 7.1 for exact requests, normalized full dialogue prompts and complete phrases, run the optional overlap command with access to the training files. Its output records counts, hashes and case identifiers. It cannot rule out shared templates or paraphrases.

```powershell
node "$v/tips/inputs.mjs" "$d/tips"
python -B "$v/tips/overlap.py" .. "$d/tips"
node "$v/tips/run.mjs" "$d/tips" release cuda:0
node "$v/tips/check.mjs" "$d/tips" release
```

For a rehearsal with the older writer, use `control` in both of the last two commands. For a human comparison, use the blind form in the delivery and keep the scoring key in the evidence archive separate. Rating the practicality of a suggestion requires human judgment.
