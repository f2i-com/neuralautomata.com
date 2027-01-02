# Legacy regression results

Language NCA 2.3 and 2.2 Preview answered the same questions in the original order. Each passage started a fresh conversation. The older panels are public regression checks. These results cannot estimate performance on unseen passages.

## Exact turns

| Panel | Turns | Preview | 2.3 | Gained | Lost | Net | Complete stories, Preview → 2.3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2.2 independent | 300 | 300 (100.0%) | 292 (97.3%) | 0 | 8 | -8 | 60 → 54 of 60 |
| 2.2 stress | 288 | 247 (85.8%) | 247 (85.8%) | 10 | 10 | 0 | 64 → 66 of 96 |
| 2.1 independent | 300 | 144 (48.0%) | 142 (47.3%) | 12 | 14 | -2 | 9 → 8 of 60 |
| 2.1 movement | 150 | 142 (94.7%) | 131 (87.3%) | 0 | 11 | -11 | 52 → 43 of 60 |
| 2.0 independent | 332 | 167 (50.3%) | 123 (37.0%) | 3 | 47 | -44 | 3 → 1 of 50 |
| All turns | 1370 | 1000 (73.0%) | 935 (68.2%) | 25 | 90 | -65 | 188 → 172 of 326 |

910 turns were exact for both versions. Both missed 345 turns. Across 134 groups, 11 gained exact turns overall and 45 lost ground. Totals weight each turn equally. Each 2.0 story counts as a group. The other panels use the original family or cluster assignments.

## Remaining errors

Each pair shows the count for Preview followed by 2.3. Incorrect answers count returned answers with a content mismatch. Misses count answerable turns on which the reader gave no answer. Evidence errors have correct content but different supporting sentences. Other errors cover non-answer actions such as clarification.

| Panel | Incorrect answers | Misses | Evidence only | Other errors |
| --- | ---: | ---: | ---: | ---: |
| 2.2 independent | 0 → 0 | 0 → 8 | 0 → 0 | 0 → 0 |
| 2.2 stress | 5 → 3 | 33 → 35 | 1 → 1 | 2 → 2 |
| 2.1 independent | 1 → 2 | 142 → 144 | 0 → 2 | 13 → 10 |
| 2.1 movement | 0 → 3 | 8 → 16 | 0 → 0 | 0 → 0 |
| 2.0 independent | 2 → 7 | 119 → 148 | 7 → 12 | 37 → 42 |
| All turns | 8 → 15 | 302 → 351 | 8 → 15 | 52 → 54 |

On 13 turns, 2.3 gave an incorrect answer where Preview had avoided one. On 6 turns, Preview gave an incorrect answer and 2.3 avoided one. A switch from an incorrect answer to abstention can still miss the gold target.

### Incorrect answers from 2.3

Of the 15 incorrect answers, 10 returned the wrong value or answered when the target called for another action. Preview had 8 such errors. The remaining 5 in 2.3 returned the expected value but missed a required field. These still count against the original score. The final column identifies the first mismatch.

| Panel | Story | Turn | Category | Expected | Returned | Preview | Mismatch |
| --- | --- | ---: | --- | --- | --- | --- | --- |
| 2.2 stress | plans-c | 3 | home | UNKNOWN | Hull | Hull | action |
| 2.2 stress | plans-d | 2 | move_destination | UNKNOWN | Bath | UNKNOWN | action |
| 2.2 stress | route-c | 1 | move_destination | UNKNOWN | Dallas | UNKNOWN | action |
| 2.1 independent | independent-009 | 3 | followup | Bill | Greta | Greta | value |
| 2.1 independent | independent-014 | 5 | missing | UNKNOWN | Eamon | UNKNOWN | action |
| 2.1 movement | relocation-12-1 | 3 | uncategorized | Dubbo | Comfrey | Dubbo | value |
| 2.1 movement | relocation-14-2 | 1 | uncategorized | Cork | Kilkenny | Cork | value |
| 2.1 movement | relocation-14-3 | 1 | uncategorized | Galway | Kilkenny | Galway | value |
| 2.0 independent | independent-04 | 1 | visited | Rainhaven | Rainhaven | Rainhaven | relation visited → past_visit |
| 2.0 independent | independent-10 | 1 | wants_to_visit | Saltmead | Pine Reach | Saltmead | value |
| 2.0 independent | independent-35 | 2 | possible_move | Almond Cross | Maple Ferry | Almond Cross | value |
| 2.0 independent | independent-37 | 6 | origin | Claybridge | Claybridge | UNKNOWN | relation origin → past_home |
| 2.0 independent | independent-40 | 2 | works_in | Mallow Fen | Mallow Fen | UNKNOWN | subject Ruth → Work |
| 2.0 independent | independent-40 | 3 | visited | Birch Shore | Birch Shore | Birch Shore | relation visited → past_visit |
| 2.0 independent | independent-50 | 9 | visited | Wild Cape | Wild Cape | Wild Cape | relation visited → past_visit |

## Changes in exactness

The 90 regressions break down into 64 (missed answer), 10 (incorrect answer), 8 (other action), 8 (evidence).

The last column names the error the losing version made.

| Panel | Story | Turn | Category | Change | Error |
| --- | --- | ---: | --- | --- | --- |
| 2.2 independent | conversation-010 | 2 | inverse | loss | missed answer |
| 2.2 independent | conversation-011 | 2 | inverse | loss | missed answer |
| 2.2 independent | conversation-022 | 5 | nested | loss | missed answer |
| 2.2 independent | conversation-023 | 5 | nested | loss | missed answer |
| 2.2 independent | conversation-024 | 5 | nested | loss | missed answer |
| 2.2 independent | conversation-026 | 1 | direct | loss | missed answer |
| 2.2 independent | conversation-026 | 2 | nested | loss | missed answer |
| 2.2 independent | conversation-026 | 3 | inverse | loss | missed answer |
| 2.2 stress | harvest-a | 1 | help_subject | gain | missed answer |
| 2.2 stress | harvest-a | 2 | help_object | gain | missed answer |
| 2.2 stress | harvest-c | 1 | help_subject | gain | missed answer |
| 2.2 stress | harvest-d | 2 | help_object | gain | incorrect answer |
| 2.2 stress | confidence-d | 1 | trust_subject | loss | missed answer |
| 2.2 stress | confidence-d | 2 | trust_object | loss | missed answer |
| 2.2 stress | stable-a | 3 | trust_subject | loss | missed answer |
| 2.2 stress | stable-d | 3 | trust_subject | loss | missed answer |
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
| 2.2 stress | neighbors-b | 3 | move_destination | loss | missed answer |
| 2.2 stress | neighbors-c | 2 | move_destination | loss | missed answer |
| 2.1 independent | independent-001 | 3 | inverse | loss | missed answer |
| 2.1 independent | independent-002 | 3 | inverse | gain | missed answer |
| 2.1 independent | independent-005 | 5 | missing | loss | other action |
| 2.1 independent | independent-013 | 3 | multiple | gain | missed answer |
| 2.1 independent | independent-014 | 5 | missing | loss | incorrect answer |
| 2.1 independent | independent-016 | 2 | followup | loss | missed answer |
| 2.1 independent | independent-019 | 1 | inverse | loss | missed answer |
| 2.1 independent | independent-019 | 3 | nested | loss | missed answer |
| 2.1 independent | independent-023 | 2 | followup | loss | missed answer |
| 2.1 independent | independent-025 | 1 | inverse | gain | missed answer |
| 2.1 independent | independent-027 | 1 | inverse | gain | missed answer |
| 2.1 independent | independent-029 | 5 | missing | gain | other action |
| 2.1 independent | independent-030 | 3 | inverse | loss | missed answer |
| 2.1 independent | independent-033 | 5 | missing | gain | other action |
| 2.1 independent | independent-038 | 1 | direct | loss | evidence |
| 2.1 independent | independent-038 | 3 | inverse | gain | missed answer |
| 2.1 independent | independent-041 | 1 | direct | loss | missed answer |
| 2.1 independent | independent-043 | 3 | multiple | gain | missed answer |
| 2.1 independent | independent-051 | 4 | missing | loss | other action |
| 2.1 independent | independent-053 | 2 | missing | gain | other action |
| 2.1 independent | independent-054 | 2 | followup | loss | missed answer |
| 2.1 independent | independent-057 | 1 | multiple | gain | missed answer |
| 2.1 independent | independent-057 | 2 | missing | gain | other action |
| 2.1 independent | independent-058 | 5 | missing | gain | other action |
| 2.1 independent | independent-060 | 1 | inverse | loss | missed answer |
| 2.1 independent | independent-060 | 2 | direct | loss | evidence |
| 2.1 movement | relocation-03-1 | 1 | uncategorized | loss | missed answer |
| 2.1 movement | relocation-03-3 | 1 | uncategorized | loss | missed answer |
| 2.1 movement | relocation-12-1 | 1 | uncategorized | loss | missed answer |
| 2.1 movement | relocation-12-1 | 3 | uncategorized | loss | incorrect answer |
| 2.1 movement | relocation-12-3 | 1 | uncategorized | loss | missed answer |
| 2.1 movement | relocation-13-2 | 1 | uncategorized | loss | missed answer |
| 2.1 movement | relocation-13-3 | 1 | uncategorized | loss | missed answer |
| 2.1 movement | relocation-14-2 | 1 | uncategorized | loss | incorrect answer |
| 2.1 movement | relocation-14-3 | 1 | uncategorized | loss | incorrect answer |
| 2.1 movement | relocation-18-1 | 2 | uncategorized | loss | missed answer |
| 2.1 movement | relocation-18-1 | 3 | uncategorized | loss | missed answer |
| 2.0 independent | independent-01 | 2 | works_in | loss | missed answer |
| 2.0 independent | independent-01 | 3 | owns | loss | missed answer |
| 2.0 independent | independent-04 | 1 | visited | loss | incorrect answer |
| 2.0 independent | independent-04 | 2 | wants_to_visit | loss | missed answer |
| 2.0 independent | independent-04 | 3 | lives_in | loss | missed answer |
| 2.0 independent | independent-04 | 4 | works_in | loss | missed answer |
| 2.0 independent | independent-05 | 2 | lives_in | loss | missed answer |
| 2.0 independent | independent-05 | 4 | trusts | loss | other action |
| 2.0 independent | independent-06 | 1 | lives_in | loss | evidence |
| 2.0 independent | independent-06 | 2 | works_in | loss | missed answer |
| 2.0 independent | independent-06 | 3 | origin | loss | missed answer |
| 2.0 independent | independent-06 | 4 | move_time | loss | missed answer |
| 2.0 independent | independent-08 | 3 | possible_move | loss | missed answer |
| 2.0 independent | independent-08 | 4 | works_in | loss | missed answer |
| 2.0 independent | independent-08 | 5 | origin | loss | other action |
| 2.0 independent | independent-10 | 1 | wants_to_visit | loss | incorrect answer |
| 2.0 independent | independent-10 | 2 | visited | loss | missed answer |
| 2.0 independent | independent-11 | 1 | lives_in | loss | evidence |
| 2.0 independent | independent-11 | 2 | origin | loss | missed answer |
| 2.0 independent | independent-11 | 4 | move_reason | loss | missed answer |
| 2.0 independent | independent-11 | 5 | moved_with | loss | missed answer |
| 2.0 independent | independent-13 | 1 | trusts | loss | evidence |
| 2.0 independent | independent-13 | 2 | trusts | loss | missed answer |
| 2.0 independent | independent-13 | 5 | lives_in | loss | missed answer |
| 2.0 independent | independent-14 | 2 | works_in | loss | missed answer |
| 2.0 independent | independent-14 | 3 | lives_in | loss | missed answer |
| 2.0 independent | independent-15 | 1 | lives_in | loss | missed answer |
| 2.0 independent | independent-15 | 2 | origin | loss | missed answer |
| 2.0 independent | independent-16 | 6 | works_in | gain | other action |
| 2.0 independent | independent-17 | 5 | wants_to_visit | loss | missed answer |
| 2.0 independent | independent-21 | 7 | age | loss | other action |
| 2.0 independent | independent-23 | 4 | visited | loss | missed answer |
| 2.0 independent | independent-28 | 5 | trusts | gain | missed answer |
| 2.0 independent | independent-30 | 7 | possible_move | loss | other action |
| 2.0 independent | independent-34 | 6 | lives_in | gain | missed answer |
| 2.0 independent | independent-35 | 2 | possible_move | loss | incorrect answer |
| 2.0 independent | independent-35 | 3 | lives_in | loss | missed answer |
| 2.0 independent | independent-35 | 5 | visited | loss | missed answer |
| 2.0 independent | independent-35 | 6 | wants_to_visit | loss | missed answer |
| 2.0 independent | independent-38 | 7 | lives_in | loss | other action |
| 2.0 independent | independent-40 | 4 | visited | loss | missed answer |
| 2.0 independent | independent-41 | 8 | possible_move | loss | other action |
| 2.0 independent | independent-44 | 1 | age | loss | evidence |
| 2.0 independent | independent-44 | 3 | wants_to_visit | loss | evidence |
| 2.0 independent | independent-46 | 5 | works_in | loss | missed answer |
| 2.0 independent | independent-48 | 5 | origin | loss | missed answer |
| 2.0 independent | independent-48 | 6 | move_time | loss | missed answer |
| 2.0 independent | independent-49 | 8 | lives_in | loss | evidence |
| 2.0 independent | independent-50 | 8 | wants_to_visit | loss | missed answer |
| 2.0 independent | independent-50 | 9 | visited | loss | incorrect answer |

## Scoring and replay

Exactness requires the gold action, the same set of values, any required subject and relation, all requested clarification candidates, and the same supporting sentence numbers. The comparison uses the archived Preview records from the five 2.2 extra traces. The 2.3 worker receives only passages and questions. The raw records preserve both predictions, the gold turn, the passage, and the evidence used to score 2.3.

Run `node regression.cjs --verify` to check both scores, the pinned historical transcript, the source hashes and this report from the saved files. In a full checkout, `node regression.cjs --preflight` also replays the 2.2 Preview runtime. Run `node regression.cjs` to regenerate results from the five older panels and the local 2.3 runtime. The summary is in `results/regression.json` and the five compressed line-delimited traces are in `results/regression-*.jsonl.gz`.
