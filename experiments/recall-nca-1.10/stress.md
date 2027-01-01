# Named comparisons

After Ken says “Mara follows Pia”, Lucia says “Orla follows the same person as Mara”. Version 1.9 records Mara as the person Orla follows. Version 1.10 records Pia and credits Lucia. A later edit or withdrawal by Ken leaves Lucia’s report intact.

| Wording | Version | Trials | Exact history | Incorrect writes | Missing writes | Exact board | Correct answer |
|---|---|---:|---:|---:|---:|---:|---:|
| Explicit | 1.9 | 480 | 480 | 0 | 0 | 480 | 480 |
| Explicit | 1.10 | 480 | 480 | 0 | 0 | 480 | 480 |
| Named | 1.9 | 480 | 0 | 240 | 480 | 30 | 30 |
| Named | 1.10 | 480 | 480 | 0 | 0 | 480 | 480 |
| No write expected | 1.9 | 300 | 180 | 120 | 0 | 180 | 180 |
| No write expected | 1.10 | 300 | 300 | 0 | 0 | 300 | 300 |

Each positive comparison has a control with the same facts stated explicitly. The eight contexts cover direct comparison, recent distractors, edits before and after copying, withdrawal after copying, agreement, withdrawal resolving a conflict, and disagreement over the recipient. Five more cases require no new report when the person or field is missing, sources disagree, the sole report is withdrawn, or the comparison is negated.

Exact history checks every report and withdrawal in order, including turn, speaker, person, field and value. A wrong value counts as one incorrect write and one missing write. Rejections without writes can pass a no-write case. The final board and one question about the recipient are scored separately. In 30 named cases, 1.9 answered “Conflict” correctly despite recording the wrong person.

Run `python stress.py` to regenerate [totals](results/stress.csv) and [case traces](results/stress_cases.csv). Each version saw 252 scripted dialogues across six fields and two name/value assignments, repeated with seeds 1–5. These controls measure the tested wording only.
