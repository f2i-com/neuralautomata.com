# Shared wording under controlled changes

Run `python -B stress.py` in this directory to regenerate [counts by form](results/stress.csv) and [individual trials](results/stress_cases.csv). Each version runs 1,020 short conversations from a fresh memory, with 1,140 questions about the second named person. The same prompts run on both versions.

## Results

| Measure | 1.8 | 1.9 |
| --- | ---: | ---: |
| Conversations with every report correct | 600 / 1,020 | 1,020 / 1,020 |
| Conversations with every board entry correct | 600 / 1,020 | 1,020 / 1,020 |
| Correct answers about the second person | 780 / 1,140 | 1,140 / 1,140 |
| Missing reports | 420 | 0 |
| Extra reports | 0 | 0 |

Both versions passed every explicit repetition and the two-predicate “so does” form. Version 1.8 missed 300 reports in short replies and their correction and dissent variants. It also missed 60 reports after “as does” and lost the initial positive claim in all 60 inline negatives. In those negatives the answer about the second person was correctly unknown, so only checking that answer would have hidden the loss.

These are development checks. The inline negative and “so does” cases helped diagnose and correct the 1.9 handling of negation before the reported run.

## Design

Each of 17 forms uses six primary fields, two name and value combinations per field, and seeds 1 through 5. That gives 60 trials per form per version. Seeds repeat the same prompts, so the counts describe conformance to constructed examples. They do not estimate the frequency of success on ordinary conversations.

| Family | What changes | Required behavior |
| --- | --- | --- |
| Single | Compare an explicit repetition with “and so does Saskia”, “and Saskia does too” and “as does Saskia” | Write both reports under Ken. |
| Pair | Compare two fully repeated predicates with “and so does Saskia” after a pair introduced by “both” | Write both fields for both people. Ask both questions about Saskia. |
| Reply | Compare Lucia's full sentence with “So does Saskia”, “Saskia does too” and “Saskia too” | Write the second report under Lucia. |
| Negative | Use a full negative reply, a short negative reply, or an inline “but Saskia doesn't” | Retain the first positive report. Leave Saskia's field unknown. |
| Correction | After Lucia's full or short answer, Ken corrects the original person's value | Change the first person's field and preserve Saskia's original value. |
| Dissent | After Lucia's full or short answer, Ken gives a different value for Saskia | Keep both sources and return `Conflict` for Saskia. |

## Scoring

**Exact reports** requires the entire multiset of accepted reports to match. Each record includes turn number, speaker, person, field and value. Within a turn, order is immaterial. A duplicate counts as an extra report. A wrong source costs a missing report and an extra report. Each version expects 2,340 reports across the full run.

**Board** compares every non-unknown cell after routing against a separate record of the latest value for each speaker, person and field. A disagreement between active speakers gives `Conflict`. This check catches losses of the original fact even when the question about the second person has the correct answer.

**Target** counts correct natural-language answers about the second person. Each question runs on a fresh copy of the final conversation state. A rejected question counts as a miss. The trial file also records the utterances, report differences, changed board entries, probe results and parser errors.
