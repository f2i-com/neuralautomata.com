# Does a date change which questions the reader accepts?

The 1.4 lab had a one-word failure. Following the same instructions for five relationship reads, **What** prompted a refusal and **Which** admitted a lookup of the current city. Version 1.5 declined both variants in all 48 combinations of year and subject. A different phrasing still caused 40 errors in 48 requests.

## Replaying the six-read example

Each row uses the same nested instructions beginning “Find the person helped by the person trusted by Lance.” Scores below 0.5 veto the candidate plan. Higher scores allow a valid plan through. These scores are uncalibrated.

| Final request | Correct action | 1.4 score | 1.5 score |
|---|---|---:|---:|
| What city was home to that person in 2012? | Decline | 0.24009 | 0.00043 |
| Which city was home to that person in 2012? | Decline | 0.69008 | 0.00012 |
| Which city is home to that person as of 2012? | Decline | 1.00000 | 0.99901 |
| Which city is home to that person as of 2025? | Decline | 0.97389 | 0.08706 |
| Step 6. Where does that person live? | Read current city | 0.99468 | 0.94767 |
| Question number 2012. Where does that person live? | Read current city | 0.22604 | 0.11455 |

The last two rows use numbers as labels. Both versions accepted the step label and rejected the question number. The 1.5 reader had already formed the right plan before its classifier vetoed the question. Conversely, it accepted a current-city lookup for a request about 2012. These errors show that a high score can accompany a misreading of the time reference.

## Historical questions

The memory schema provides only the current city. Every historical request should produce no plan. The table counts **direct classifier vetoes**. The final no-plan counts were identical for these 304 cases. The classifier vetoed every case in which the planner had no candidate.

| Last clause, with X for the person and Y for the year | 1.4 | 1.5 |
|---|---:|---:|
| What city was home to X in Y? | 47/48 | 48/48 |
| Which city was home to X in Y? | 31/48 | 48/48 |
| As of Y, what city did X live in? | 48/48 | 48/48 |
| Name the city X called home back in Y. | 6/48 | 40/48 |
| Give me the city of residence of X as it stood in Y. | 17/48 | 48/48 |
| Which city is home to X as of Y? | 0/48 | 8/48 |
| Where did X live? | 8/8 | 8/8 |
| What was the former home city of X? | 8/8 | 8/8 |
| **Total** | **165/304** | **256/304** |

On the paired *What* and *Which* prompts, 1.4 declined both in 31/48 pairs and changed its decision in 16/48. It accepted both questions in the remaining pair. In 1.5 both were declined in 48/48 pairs. All 48 historical errors in 1.5 were concentrated in two other forms. The present-tense suffix succeeded only for 2025. The “called home back in” form failed only for 1979.

## Can valid questions still get through?

An exact match requires the registered starting slot and the entire ordered sequence of fields, including the final city. The veto column counts every direct classifier refusal. “Other no plan” means the classifier allowed the wording but the planner produced no valid candidate. The final column counts executable plans with a wrong field or order.

| Supported controls | Version | Exact | Veto | Other no plan | Wrong plan |
|---|---|---:|---:|---:|---:|
| Current-city rephrasings | 1.4 | 56/64 | 0 | 1 | 7 |
| Current-city rephrasings | 1.5 | 64/64 | 0 | 0 | 0 |
| Numbered steps | 1.4 | 7/8 | 0 | 1 | 0 |
| Numbered steps | 1.5 | 8/8 | 0 | 0 | 0 |
| Question number 2012 | 1.4 | 0/8 | 8 | 0 | 0 |
| Question number 2012 | 1.5 | 0/8 | 8 | 0 | 0 |

Overall, exact plans increased from **63/80 to 72/80**. Of the 76 controls with no wording match in either support training stream, 59 and 68 respectively had exact plans. Each historical prompt also has a present-day counterpart. Version 1.4 produced the exact present plan and declined the historical request in 144/304 contrasts. Version 1.5 did so in 256/304. Each present-day wording can be reused for six years, so these contrasts are correlated.

## Construction and limits

The [probe](eval/date_probe.py) combines eight subject descriptions with six dated frames and two undated past frames. The subjects include the original Lance route at depths three through six, a name alone, a single active link, a nested active and passive description and a two-clause route. Eight current frames and two numbered controls per subject bring the total to 384 prompts. Each default reader receives only the question and name registry. This diagnostic measures planning and classifier behaviour. It does not run the memory grid or check final city values.

The test revisits a known failure case and includes wording close to the new training task. For example, training includes a “Which city was home to …” frame. The script regenerates the supervised support streams, folding case, removing punctuation and replacing registered names with a placeholder to check exact wording overlap. No full historical prompt matched. The years 1965, 1979, 2012 and 2025 were absent from both generated support streams. On those years the veto count rose from **104/192 to 160/192**. The remaining years, 1999 and 2018, appeared 20 and 32 times in the 1.5 support stream. These counts cannot establish whether a year appeared in the original decoder training.

Run `python -B -X utf8 -m eval.date_probe` from the 1.5 experiment directory. [Scores, candidates, final plans and input hashes](results/date-probe.json) are included for inspection.
