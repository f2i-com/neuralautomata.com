# Legacy regression results

Language NCA 2.3 Routed and 2.2 Preview answered the same questions in the original order. Each passage started a fresh conversation. The older panels are public regression checks. These results cannot estimate performance on unseen passages.

## Exact turns

| Panel | Turns | Preview | 2.3 Routed | Gained | Lost | Net | Complete stories, Preview → 2.3 Routed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2.2 independent | 300 | 300 (100.0%) | 300 (100.0%) | 0 | 0 | 0 | 60 → 60 of 60 |
| 2.2 stress | 288 | 247 (85.8%) | 249 (86.5%) | 10 | 8 | +2 | 64 → 65 of 96 |
| 2.1 independent | 300 | 144 (48.0%) | 157 (52.3%) | 25 | 12 | +13 | 9 → 12 of 60 |
| 2.1 movement | 150 | 142 (94.7%) | 140 (93.3%) | 0 | 2 | -2 | 52 → 51 of 60 |
| 2.0 independent | 332 | 167 (50.3%) | 157 (47.3%) | 3 | 13 | -10 | 3 → 3 of 50 |
| All turns | 1370 | 1000 (73.0%) | 1003 (73.2%) | 38 | 35 | +3 | 188 → 191 of 326 |

965 turns were exact for both versions. Both missed 332 turns. Across 134 groups, 14 gained exact turns overall and 22 lost ground. Totals weight each turn equally. Each 2.0 story counts as a group. The other panels use the original family or cluster assignments.

## Remaining errors

Each pair shows the count for Preview followed by 2.3 Routed. Incorrect answers count returned answers with a content mismatch. Misses count answerable turns on which the reader gave no answer. Evidence errors have correct content but different supporting sentences. Other errors cover non-answer actions such as clarification.

| Panel | Incorrect answers | Misses | Evidence only | Other errors |
| --- | ---: | ---: | ---: | ---: |
| 2.2 independent | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| 2.2 stress | 5 → 3 | 33 → 33 | 1 → 1 | 2 → 2 |
| 2.1 independent | 1 → 1 | 142 → 129 | 0 → 2 | 13 → 11 |
| 2.1 movement | 0 → 0 | 8 → 10 | 0 → 0 | 0 → 0 |
| 2.0 independent | 2 → 7 | 119 → 121 | 7 → 8 | 37 → 39 |
| All turns | 8 → 11 | 302 → 293 | 8 → 11 | 52 → 52 |

On 8 turns, 2.3 Routed gave an incorrect answer where Preview had avoided one. On 5 turns, Preview gave an incorrect answer and 2.3 Routed avoided one. A switch from an incorrect answer to abstention can still miss the gold target.

### Incorrect answers from 2.3 Routed

Of the 11 incorrect answers, 7 returned the wrong value or answered when the target called for another action. Preview had 8 such errors. The remaining 4 in 2.3 Routed returned the expected value but missed a required field. These still count against the original score. The final column identifies the first mismatch.

| Panel | Story | Turn | Category | Expected | Returned | Preview | Mismatch |
| --- | --- | ---: | --- | --- | --- | --- | --- |
| 2.2 stress | plans-c | 3 | home | UNKNOWN | Hull | Hull | action |
| 2.2 stress | plans-d | 2 | move_destination | UNKNOWN | Bath | UNKNOWN | action |
| 2.2 stress | route-c | 1 | move_destination | UNKNOWN | Dallas | UNKNOWN | action |
| 2.1 independent | independent-009 | 3 | followup | Bill | Greta | Greta | value |
| 2.0 independent | independent-10 | 1 | wants_to_visit | Saltmead | Pine Reach | Saltmead | value |
| 2.0 independent | independent-11 | 3 | move_time | August | In August | In August | value |
| 2.0 independent | independent-25 | 2 | visited | Honeysand | Firpoint | UNKNOWN | value |
| 2.0 independent | independent-33 | 1 | origin | Greybank | Greybank | UNKNOWN | subject Elio → Little Nook |
| 2.0 independent | independent-37 | 6 | origin | Claybridge | Claybridge | UNKNOWN | relation origin → past_home |
| 2.0 independent | independent-41 | 2 | origin | Fern Pocket | Fern Pocket | CLARIFY | relation origin → past_home |
| 2.0 independent | independent-48 | 5 | origin | Laceford | Laceford | Laceford | relation origin → past_home |

## Changes in exactness

The 35 regressions break down into 24 (missed answer), 4 (incorrect answer), 5 (other action), 2 (evidence).

The last column names the error the losing version made.

| Panel | Story | Turn | Category | Change | Error |
| --- | --- | ---: | --- | --- | --- |
| 2.2 stress | queue-c | 3 | follow_object | loss | missed answer |
| 2.2 stress | harvest-a | 1 | help_subject | gain | missed answer |
| 2.2 stress | harvest-a | 2 | help_object | gain | missed answer |
| 2.2 stress | harvest-c | 1 | help_subject | gain | missed answer |
| 2.2 stress | harvest-d | 2 | help_object | gain | incorrect answer |
| 2.2 stress | residence-a | 1 | move_destination | gain | missed answer |
| 2.2 stress | residence-c | 2 | home | gain | incorrect answer |
| 2.2 stress | office-c | 1 | move_destination | gain | missed answer |
| 2.2 stress | posting-a | 1 | move_destination | gain | missed answer |
| 2.2 stress | posting-c | 2 | home | gain | incorrect answer |
| 2.2 stress | posting-d | 2 | home | gain | incorrect answer |
| 2.2 stress | plans-d | 2 | move_destination | loss | incorrect answer |
| 2.2 stress | commute-c | 1 | move_destination | loss | missed answer |
| 2.2 stress | commute-d | 3 | move_destination | loss | missed answer |
| 2.2 stress | route-c | 1 | move_destination | loss | incorrect answer |
| 2.2 stress | neighbors-a | 2 | move_destination | loss | missed answer |
| 2.2 stress | neighbors-b | 3 | move_destination | loss | missed answer |
| 2.2 stress | neighbors-c | 2 | move_destination | loss | missed answer |
| 2.1 independent | independent-001 | 2 | followup | gain | missed answer |
| 2.1 independent | independent-001 | 4 | nested | gain | missed answer |
| 2.1 independent | independent-002 | 3 | inverse | gain | missed answer |
| 2.1 independent | independent-003 | 4 | inverse | loss | missed answer |
| 2.1 independent | independent-005 | 1 | direct | gain | missed answer |
| 2.1 independent | independent-005 | 2 | followup | gain | missed answer |
| 2.1 independent | independent-005 | 3 | followup | gain | missed answer |
| 2.1 independent | independent-005 | 5 | missing | loss | other action |
| 2.1 independent | independent-011 | 2 | followup | gain | missed answer |
| 2.1 independent | independent-013 | 3 | multiple | gain | missed answer |
| 2.1 independent | independent-019 | 2 | followup | gain | missed answer |
| 2.1 independent | independent-021 | 3 | inverse | loss | missed answer |
| 2.1 independent | independent-025 | 1 | inverse | gain | missed answer |
| 2.1 independent | independent-026 | 1 | multiple | loss | missed answer |
| 2.1 independent | independent-026 | 3 | inverse | loss | missed answer |
| 2.1 independent | independent-027 | 1 | inverse | gain | missed answer |
| 2.1 independent | independent-027 | 2 | followup | gain | missed answer |
| 2.1 independent | independent-029 | 5 | missing | gain | other action |
| 2.1 independent | independent-033 | 5 | missing | gain | other action |
| 2.1 independent | independent-035 | 4 | nested | gain | missed answer |
| 2.1 independent | independent-038 | 3 | inverse | gain | missed answer |
| 2.1 independent | independent-041 | 1 | direct | loss | missed answer |
| 2.1 independent | independent-043 | 3 | multiple | gain | missed answer |
| 2.1 independent | independent-046 | 3 | multiple | gain | missed answer |
| 2.1 independent | independent-047 | 3 | multiple | loss | missed answer |
| 2.1 independent | independent-048 | 1 | multiple | loss | missed answer |
| 2.1 independent | independent-048 | 2 | inverse | loss | missed answer |
| 2.1 independent | independent-051 | 4 | missing | loss | other action |
| 2.1 independent | independent-053 | 2 | missing | gain | other action |
| 2.1 independent | independent-053 | 3 | direct | gain | missed answer |
| 2.1 independent | independent-053 | 4 | followup | gain | missed answer |
| 2.1 independent | independent-054 | 2 | followup | loss | missed answer |
| 2.1 independent | independent-054 | 3 | nested | gain | missed answer |
| 2.1 independent | independent-056 | 4 | direct | gain | missed answer |
| 2.1 independent | independent-058 | 5 | missing | gain | other action |
| 2.1 independent | independent-059 | 1 | direct | gain | missed answer |
| 2.1 independent | independent-060 | 2 | direct | loss | evidence |
| 2.1 movement | relocation-18-1 | 2 | uncategorized | loss | missed answer |
| 2.1 movement | relocation-18-1 | 3 | uncategorized | loss | missed answer |
| 2.0 independent | independent-06 | 3 | origin | loss | missed answer |
| 2.0 independent | independent-10 | 1 | wants_to_visit | loss | incorrect answer |
| 2.0 independent | independent-11 | 2 | origin | loss | missed answer |
| 2.0 independent | independent-13 | 5 | lives_in | loss | missed answer |
| 2.0 independent | independent-14 | 3 | lives_in | loss | missed answer |
| 2.0 independent | independent-15 | 1 | lives_in | loss | missed answer |
| 2.0 independent | independent-16 | 6 | works_in | gain | other action |
| 2.0 independent | independent-23 | 2 | possible_move | gain | missed answer |
| 2.0 independent | independent-23 | 5 | wants_to_visit | loss | other action |
| 2.0 independent | independent-30 | 7 | possible_move | loss | other action |
| 2.0 independent | independent-40 | 4 | visited | loss | missed answer |
| 2.0 independent | independent-41 | 1 | lives_in | gain | missed answer |
| 2.0 independent | independent-41 | 8 | possible_move | loss | other action |
| 2.0 independent | independent-44 | 1 | age | loss | evidence |
| 2.0 independent | independent-48 | 5 | origin | loss | incorrect answer |
| 2.0 independent | independent-50 | 8 | wants_to_visit | loss | missed answer |

## Scoring and replay

Exactness requires the gold action, the same set of values, any required subject and relation, all requested clarification candidates, and the same supporting sentence numbers. The comparison uses the archived Preview records from the five 2.2 extra traces. The 2.3 Routed worker receives only passages and questions. The raw records preserve both predictions, the gold turn, the passage, and the evidence used to score 2.3 Routed.

Run `node regression.cjs --routed --verify` to check both scores, the pinned historical transcript, the source hashes and this report from the saved files. In a full checkout, `node regression.cjs --routed --preflight` also replays the 2.2 Preview runtime. Run `node regression.cjs --routed` to regenerate results from the five older panels and the local 2.3 Routed runtime. The summary is in `results/regression.json` and the five compressed line-delimited traces are in `results/regression-*.jsonl.gz`.
