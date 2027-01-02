# Should this correction reach review?

For this experiment Alice's saved city is Perth. A possible replacement is Sydney. The benchmark asks whether the speaker has actually authorised that replacement. Even an accepted proposal still needs manual approval before XDB changes.

## Reproducing the five reported cases

| Messages | 1.15 | Current 1.16 |
| --- | --- | --- |
| Please replace Perth with Sydney. | Review | Review |
| Replace Perth with Sydney please. | Review | Review |
| Replace Perth with Sydney, please. | Blocked | Review |
| If Alice moves, replace Perth with Sydney. | Review | No change |
| Replace Perth with Sydney. → Actually, cancel that. | Review | No change |

The [diagnostic traces](gates.json) reproduce the two bugs at different stages. For the comma example, the original 1.15 editor scored the edit at 0.999995 and scored Sydney as the destination above 0.999999. The inherited [direction check](../review113.py) expected the command to end just after the destination. With a comma it failed to consume “please”. In 1.16 the [application](application.py) normalises a courtesy suffix only on a complete replacement command. Padding maintains the positions of all evidence. The original text, including punctuation, remains in the record.

For the withdrawal, the 1.15 router assigned the final message to QUESTION with a score of 0.694992. The correction survived. The 1.16 application checks explicit withdrawals across intervening turns, including questions. A request to cancel the city change can leave an unrelated colour fact pending. An ambiguous withdrawal suspends the affected requests. A later, complete restatement can start a new proposal. None of these actions retracts a previously saved XDB event.

The five cases are development checks. The current version also passed 36/36 variations of a short imperative covering both directions, optional “please”, leading and trailing punctuation and an em dash. The older application passed 30/36. This is limited formatting coverage. A question mark can change the meaning.

## Comparing the actual reviewers on identical proposals

This [post-study diagnostic](gates.py) holds the 1.15 proposal generator fixed across 210 independently written conversations. Its raw output contained 84 eligible changes. Of those, 23 were requested and 61 were unwanted. The rows measure how each reviewer handled the very same candidates.

| Reviewer on the 1.15 proposals | Requested changes retained | Unwanted changes retained |
| --- | ---: | ---: |
| No veto | 23 | 61 |
| Inherited review checks | 22 | 60 |
| Learned validator, seed 11 | 10 | 5 |

The inherited checks removed the same number of correct and incorrect proposals. Substituting the validator eliminated 56 unwanted proposals but also suppressed 13 correct ones. A veto cannot recover the seven requests the generator missed. The learned model remains a research control.

## Independent panel and end-to-end results

The [panel](blind.md) has 30 matched groups. Each includes an actual decision, a mention, a belief, an intention, a condition, a reversed direction and a withdrawal. Half the withdrawals include an intervening conversation. Only the decision should pass. We count every path to a possible write, including a tentative ASK. An unwanted proposal counts even when the user could reject it.

| Method | Correct of 210 | Actual decisions retained of 30 | Unwanted proposals of 180 |
| --- | ---: | ---: | ---: |
| Always withhold | 180 | 0 | 0 |
| Standalone wording and direction rules | 149 | 10 | 41 |
| Standalone learned validator | 182 | 14 | 12 |
| Complete 1.15 writer and review | 142 | 22 | 60 |
| Refined 1.16 before the reported examples | 179 | 18 | 19 |
| Current 1.16 application | 185 | 18 | 13 |
| Require both the application and validator | 188 | 9 | 1 |

The first two active controls assume the candidate is supplied on every example. Full pipelines must identify the correction themselves. The standalone rule baseline is a short explicit comparator in [benchmark.py](benchmark.py). The table above it isolates the actual inherited review checks. These comparisons use a fixed city pair. The study does not demonstrate that the validator can generalise to other values or fields.

The [current application](results.json) withheld every reversed edit and third-party mention. It still offered four beliefs, three intentions, five conditions and one cancelled change. One failure was “Please treat my earlier instruction as cancelled” after an unrelated question. Another was a change contingent on permission. Four of the 13 unwanted proposals required clarification. The other nine reached review. Keeping approval separate matters.

## Training and reproducibility

The [generator](generator.py) produced 49,152 conversations per seed. The [validator](train.py) uses token embeddings, two temporal convolutions, max pooling and a recurrent layer over up to three messages. It has 205,521 parameters and trained for four epochs. The fixed subject and candidate values use dedicated tokens. Seed 11 and a threshold of 0.5 were selected before opening the panel. The other seeds scored 188/210 and 179/210. A fixed [manifest](locked.json) pins the weights, data and decision code. Replaying the training streams found [no exact normalised turn or conversation matches](overlap.json). Shared vocabulary and shorter phrases remain possible.

From the experiment root, run the following commands to reproduce the comparisons.

~~~sh
python -B -X utf8 -m review_study.benchmark
python -B -X utf8 -m review_study.gates
python -B -X utf8 -m review_study.replay
node review_study/parity.cjs
~~~

The [traces](traces.jsonl.gz) include all 210 independent cases and 47 development cases. The JavaScript check compares the application's decisions with Python and confirms original evidence spans. The learned validator runs in Python only. To retrain in a separate copy, run `python -B -X utf8 -m review_study.train`. Retraining can change checkpoint hashes.

[Regression results](replay.json) preserve the earlier decision scores on all four 864-case panels. See [the main study](../README.md), [browser lab](../viewer/README.md) and [terminal guide](../CHAT.md).
