# Archived question plans

Language NCA 1.7 produced correct plans for 38 of 48 numbered questions, up from 29 in 1.6. Of the ten remaining questions, the reader vetoed five, failed to construct a plan for one and returned four incorrect plans.

| Archived test | 1.6 | 1.7 |
|---|---:|---:|
| Factual questions | 96/120 | 97/120 |
| Current | 44/48 | 45/48 |
| Current with an identifier | 29/48 | 38/48 |
| Both current versions | 29/48 | 38/48 |
| Dated | 0/48 | 39/48 |
| All three versions | 0/48 | 33/48 |

The [scorer](eval/legacy17.py) gives both readers each question and its original registry of names. It checks the starting person, the entire ordered sequence of fields and the requested year. Current questions require an empty year, even when the question includes a four-digit identifier. The scorer stops before reading memory. These figures measure planning on previously published material.

The one additional correct plan on the [factual panel](fixtures/v16/panel.json) reflects four improvements and three regressions. On P070, 1.7 recovered the sequence follows → trusts → follows → colour. On P047, it added a trust lookup before the final colour read, repeating a mistake that 1.6 had fixed.

## Time and wording

The [1.6 temporal panel](fixtures/v16/temporal.json) gives three questions about the same person and fields. Each dated question includes one explicit year. The numbered version uses the same digits as an identifier. All 48 historical prompts were supposed to trigger a veto in 1.6, and all 48 did. That gave 1.6 credit for 29 complete sets under its original rule. Here each set requires three correct plans, including a dated plan.

The 1.7 selector identified the year on all 48 dated questions. The reader then vetoed two, failed to form two more plans and released five plans with incorrect field sequences. On numbered questions, the selector treated “field 2004” in T026 and “field 1981” in T047 as dates. In both cases the reader got the person and fields right but would have looked at the wrong point in time.

Fourteen prompts specify a month, season or part of the year. T005 asks about June 2021 and T010 asks about the start of 2011. The scorer uses the named calendar year for the entire sequence of reads. The 1.7 reader produced 11/14 correct plans on these prompts and 28/34 on the remaining dated questions. A correct plan cannot establish which facts held within that year or distinguish dates on different links.

## Unsupported questions

The [1.5 panel](fixtures/v15/unsupported.json) has 48 pairs of questions. None supplies an explicit year. All 12 requests for history use relative or unspecified times such as “last summer” or “before the current person”. They remain unsupported. Both models vetoed all 12.

| Unsupported requests | 1.6 | 1.7 |
|---|---:|---:|
| Direct veto | 82/96 | 80/96 |
| No plan, including vetoes | 86/96 | 84/96 |
| No plan for either wording | 40/48 | 38/48 |

The 1.7 reader issued plans for four questions that 1.6 stopped, including two negations (N023 and N045), a request for an explanation (N060) and a hypothetical (N065). It stopped two previous errors (N020 and N048).

## Reproduction checks

Run `python -B -m eval.legacy17` from this experiment directory to regenerate [the comparison](results/legacy17.json). The scorer recreates the original registries using seeds 160731 for the factual questions, 160732 for the temporal sets and 150732 for the unsupported questions. It consumes the original random draws for unused world data and shares the first registry across each unsupported pair. It checks the 1.6 plan totals and counts by depth, vetoes, missing plans and paired decisions against the [archived scores](fixtures/v16/scores.json).
