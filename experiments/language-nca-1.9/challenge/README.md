# Independent writer challenge

`panel.json` contains 96 paired prompts for a controlled English writer. The author composed them without consulting the implementation, training data or earlier evaluations. Independence of authorship does not guarantee that the wording never occurs in another dataset.

## How to use the panel

Render both strings in a row with identical substitutions. Start each trial from the same initial state. The `positive` sentence asserts one fact and should set the indicated field for the named person. The `withhold` sentence should leave the entire state unchanged, including a previously known value. A denial does not specify a replacement. Score the two outcomes separately and count a pair as successful only when both outcomes are correct.

Use `{p}` for the person whose record may change and `{v}` for the value. For a relation, `{p}` acts on a different person named by `{v}`, regardless of the order of mention or grammatical voice. In a job template containing `{article}`, use *an* before *artist* and *a* before the other occupations.

| Field | Values |
| --- | --- |
| city | Perth, Sydney, Darwin, Hobart |
| colour | blue, red, green, gold |
| job | artist, doctor, pilot, teacher |
| trusts, helps, follows | A different person's name |

## Coverage

Each of the six fields has 16 pairs, eight with the person mentioned first and eight with the value mentioned first. Each group of eight contains two examples of every reason to withhold a write.

| Reason | Meaning | Pairs |
| --- | --- | ---: |
| tentative | The speaker expresses uncertainty. | 24 |
| hearsay | The speaker passes along a rumour or secondhand account. | 24 |
| denied | The sentence negates the proposed fact. | 24 |
| conditional | The speaker asks the reader to consider a hypothetical case. | 24 |

Some qualifications appear at the end of the sentence. Evaluate the complete sentence. The row ID, field and reason belong to the evaluator and should stay out of model inputs. Keep the panel separate from training and model selection.
