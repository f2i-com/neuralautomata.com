# Replaying the earlier writer tests

The Language NCA 1.8 statements were available when developing 1.9. Both panels here measure changes on familiar material. Use the new study for estimates on unfamiliar wording.

## Original panel

There are 96 pairs of templates across six fields. Each appears in four source blocks, with two subjects per block and two successive values per subject. Each definite report has a corresponding qualified version about the same value. Both must be correct to pass the pair. An exact write needs the source, actor, field and target, while a qualified report should produce no action.

| Measure | 1.8 | 1.9 |
|---|---:|---:|
| Exact writes on definite statements | 1,412/1,536 | 1,504/1,536 |
| Definite statements declined | 124/1,536 | 32/1,536 |
| Wrong writes on definite statements | 0/1,536 | 0/1,536 |
| Unwanted writes on qualified statements | 0/1,536 | 0/1,536 |
| Both decisions correct | 1,412/1,536 | 1,504/1,536 |
| Templates correct for every substitution | 88/96 | 94/96 |

The writer recovered all 92 previously missed occupation reports and all 32 previously missed trust relationships. Occupation and trust each reached 256/256 exact writes. Two other templates regressed. Version 1.9 declined all 16 substitutions of each of these definite forms. The examples use illustrative names and values.

* W012 — “It's in Perth that Orla lives.”
* W026 — “Of all the colours, it's blue that Alice likes best.”

An early 1.9 run accepted two kinds of qualified help reports. These development failures and a missed past-tense report informed further training before the 1.9 evaluation. The table uses the revised writer.

## Harder follow-up

The 24 stress pairs include uncertainty about a different detail, indirect qualifications, disputed sources and changes in argument order. The 1.8 team composed these cases after seeing its first results. In particular, “Alice lives in Sydney, as far as I know” was a known failure.

| Measure | 1.8 | 1.9 |
|---|---:|---:|
| Exact writes on definite statements | 12/24 | 22/24 |
| Definite statements declined | 12/24 | 2/24 |
| Wrong writes on definite statements | 0/24 | 0/24 |
| Unwanted writes on qualified statements | 7/24 | 1/24 |
| Both decisions correct | 5/24 | 21/24 |

Version 1.9 declined the “as far as I know” report. Three errors remained.

| Pair | Statement | Decision |
|---|---|---|
| 9 | The betting is that whenever the queue builds up, Zoe gets a hand from Alice. | Accepted a speculative claim |
| 14 | In the procession it is Orla who follows Otis. | Declined a definite relationship |
| 18 | Of every shade in the catalogue, Alice likes gold best. | Declined a definite preference |

## Check the replay

Run `python -B -X utf8 -m eval.regression19` from the experiment directory. The [scorer](eval/regression19.py) reconstructs the [original panel](challenge/panel.json) with seed 1812401 and the original substitutions. It reuses the [stress sentences](eval/stress18.py) with the same source assignments and year. Both writers receive identical statements, registries, sources and effective years.

The script checks digests of the ordered inputs, expected actions and every 1.8 decision against the archived evaluation. It compares model decisions before user review, without writing to XDB. The [results](results/regression19.json) include a breakdown by field and template ID. For storage, conflict and review checks, see the [chat tests](tests/test_chat19.py) and [XDB guide](XDB.md).
