# Regression on the original Language NCA worlds

**The new planner recovered 293 of 300 long-path pairs.** The previous planner recovered none at these depths. A pair earns one point only if both the original answer and the answer after changing just the city are correct. These are the same 600 worlds that informed development of 1.1. They measure regression and recovery on familiar constructions. Results on independent prompts should be read separately.

## Hold the statements fixed

The [archived fixture](fixtures/old.jsonl.gz) is a byte-for-byte copy of the 1.0 browser pilot’s [test output](https://github.com/f2i-com/neuralautomata.com/blob/348098f91b1ad931b59b82895c7b846864d54808/experiments/language-nca-1.0/results/memory/pilot-1M-swapped-11-base/test.jsonl.gz). The fixture includes every **predicted** operation, including mistakes. The new reader never receives the labelled answer, utterances or earlier plans as inputs to its question decoder. It receives only the question and a name registry. Each branch starts with fresh memory.

The [replay](eval/regression.py) compares the grid and exact store using the same sequence of writes. The [archived generator](eval/archive_worlds.py) separately reconstructs the labels and supplied-write control. The scorer checks each question, registry, transcript and full expected path against the archive. It replays the original exact-store reads and checks the before and after state hashes. The original grid column uses previously saved predictions. No model is fitted during replay.

| Requested reads | 1.0 plan, exact store | 1.1 plan, exact store | 1.1 plan, learned grid | Correct 1.1 grid traces across all branches |
|---|---:|---:|---:|---:|
| 1 | 96 | 96 | 96 | 492/500 |
| 2 | 95 | 95 | 95 | 488/500 |
| 3 | 97 | 99 | 99 | 497/500 |
| 4 | 0 | 98 | 98 | 495/500 |
| 5 | 0 | 97 | 97 | 494/500 |
| 6 | 0 | 98 | 98 | 496/500 |
| **Total** | **288/600** | **583/600** | **583/600** | **2,962/3,000** |

Each row represents 100 independent sets of facts and five related branches per set. Each question is decoded once and the same plan is used on all five branches. The exact-plan count rose from 298 to 600 of 600. The 1.1 learned grid gained 295 pairs and lost none relative to the previous exact-store result. This is a 49.17 percentage point difference with a 95% paired interval from +45.17 to +53.17 points. The interval resamples 600 entire worlds with replacement 10,000 times using seed 11391. It captures variation among these constructed worlds only.

## Isolate the change

* **Original plan.** The archived 1.0 grid got 0/600 pairs. Replaying that plan and the original writes on the 1.1 grid got 288/600, matching the dictionary. The new grid uses explicitly addressed planes with persistent latches. The architectures and memory budgets differ.
* **New plan.** With the original writes the two stores agreed exactly on all 3,000 read paths, including contributing source IDs. In the new grid, 591 original, 592 edited, 600 erased, 588 disputed and 591 distractor answers were correct. For trace scoring, each person, requested field, returned value and path length must match the reference. Agreeing with a dictionary cannot correct a bad write.
* **Supplied plans or writes.** With labelled plans and predicted writes the grid still got 583 pairs. Supplying the correct writes and keeping the 1.1 plans recovered all 600 pairs and all 3,000 full traces. These are privileged diagnostics. No advantage over a dictionary is demonstrated.

## An error that survives six correct addresses

In the edited branch of `test-6-079`, the older statement decoder responded to “Leyla now lives in Darwin.” with a clarification action. It did not record a city. Both 1.1 stores followed Āri → Néo → Èva → Kōra → Otso → Leyla, then returned **Unknown** on Leyla’s city. All 17 failed pairs had correct question plans. There were 53 errors in the 3,000 predicted event streams, including mistakes that did not affect the final answer.

## Reproduce

From the Language NCA 1.1 experiment directory, run `python -B -X utf8 -m eval.regression`. The CPU evaluation uses the `extended-11` adaptation and seven-tick learned writes. [Summary and input hashes](results/regression.json) and [per-branch comparisons](results/regression.jsonl.gz) use the same world and branch keys as the archive. An empty path is scored as Unknown for compatibility with the 1.0 final-answer metric. It cannot pass a full-trace check.
