# Symmetric comparisons

When Zoe says “Edda and Niko follow the same person” and Lucia says “Rafi and Edda follow the same person”, both comparisons can wait. Ken’s later “Rafi follows Pia” supplies the evidence. The expected sequence on Ken’s turn is Ken reporting Rafi, Lucia reporting Edda and Zoe reporting Niko, each following Pia.

| Test | Version | Exact history | Exact board | Correct answers | Missing writes | Extra writes |
|---|---|---:|---:|---:|---:|---:|
| Explicit facts | 1.10 | 360/360 | 360/360 | 780/780 | 0 | 0 |
| Explicit facts | 1.11 | 360/360 | 360/360 | 780/780 | 0 | 0 |
| Immediate comparison | 1.10 | 0/240 | 0/240 | 240/480 | 240 | 0 |
| Immediate comparison | 1.11 | 240/240 | 240/240 | 480/480 | 0 | 0 |
| Delayed comparison | 1.10 | 0/300 | 0/300 | 300/660 | 360 | 0 |
| Delayed comparison | 1.11 | 300/300 | 300/300 | 660/660 | 0 | 0 |
| No transfer expected | 1.10 | 600/600 | 600/600 | 1,200/1,200 | 0 | 0 |
| No transfer expected | 1.11 | 600/600 | 600/600 | 1,200/1,200 | 0 | 0 |

The 300 scripts cover six fields, both name orders with different values, and 25 scenarios. Each ran on seeds 1–5. Cases include irrelevant evidence, edits before and after a comparison, disputed evidence resolved by withdrawal, and cancellation attempts by the original or another speaker. No transfer is expected for weak wording, unanswered comparisons, unresolved disputes, or two known values whether they agree or differ.

Exact history checks ordered writes by turn, speaker, person and field, plus the value for each report. The raw withdrawal traces retain the echoed value in 1.10 and the blank in 1.11. Each question runs on a fresh copy for each participant, including the third person in chains.

Parser errors are counted separately, so ignoring a comparison can pass a no-transfer case. All 60 errors in 1.11 occurred when another speaker tried to cancel the comparison. In each case the original comparison still resolved correctly.

Run `python stress.py` to regenerate [summary counts](results/stress.csv) and [case traces](results/stress_cases.csv).
