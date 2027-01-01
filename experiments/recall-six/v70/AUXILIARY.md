# Recall 7.0 memory checks

Both versions passed all 480 paired checks **after** the application checked the replies against earlier messages. The writers alone still made frequent mistakes. Neither writer passed a single pair in the test of when to withhold a topic. Keep the checker enabled for these tasks.

For example, the 7.0 draft answered “You like painting.” when the user had mentioned **sand painting**. The display restored “You like sand painting.” On a question about a city, the draft said “Róisín Kelly lives in SÁnyo.” The display copied “Róisín Kelly lives in São Paulo.” from the original message. These examples are `preference68-002` side 0 and `spans69-direct-000` side 0.

## Results

Each pair changes a detail in the conversation. Both replies must pass for the pair to count. The draft is the writer’s greedy output given the reader’s prompt. The display includes the application’s evidence checks, source copying, clarification and refusal rules. Every row below had the same display score with both versions.

| Test | Pairs | 6.9 draft | 7.0 draft | Checked display |
|---|---:|---:|---:|---:|
| Earlier hobby, original 6.7 test | 32 | 32 | 32 | 32 |
| Supported topics and preferences | 96 | 78 | 80 | 96 |
| Withhold or clarify unsupported topics | 64 | 0 | 0 | 64 |
| Name, city and missing-link wording | 128 | 90 | 90 | 128 |
| Exact Unicode spelling and wording | 80 | 13 | 14 | 80 |
| Withhold or clarify unsupported cities | 80 | — | — | 80 |

The city abstention rule requires the application’s evidence state, so there is no corresponding draft score. On these 160 individual turns the literal phrase “lives in” appeared in **98** previous drafts and **110** new drafts. A phrase count alone cannot tell whether the writer asserted a fact. Neither application copied a disputed, denied, quoted, tentative or assistant-only city. No unsupported claim was verified on these tests.

### Topic memory

The supported topic score rose by two pairs. Six pairs improved and four regressed. The difference was +2.08 percentage points, with a 95% paired bootstrap interval of −4.17 to +8.33 points across 10,000 draws. This result leaves the direction uncertain.

| Draft test | 6.9 out of 16 | 7.0 out of 16 |
|---|---:|---:|
| First activity | 14 | 16 |
| Previous activity | 16 | 16 |
| Current activity after switching | 15 | 16 |
| Current preference | 15 | 14 |
| Prior preference | 16 | 16 |
| Ask one question about the first activity | 2 | 2 |

The last task needs both the right subject and a question. In `followup68-000`, the new writer asked “What do you enjoy about birdwatching?” on one side. On the other it asked “What would you like to try next?” and missed the subject. The display used “What got you interested in glass blowing?” The older 6.7 callback test uses its own [scoring rules](../v67/eval/score.mjs). It stays separate.

All 256 supported topic and callback turns had exact source offsets. The display kept 233 of the new drafts verbatim, up from 228. It intervened on all 128 unsupported topic turns for both writers. Those cases involve a withdrawn preference, an explicit refusal, ambiguous statements and untrusted sources.

### Names and cities

The [6.8 spelling test](../v68/copy-cases.py) permits Unicode normalization, straight versus curly apostrophes, outer whitespace and one final punctuation mark. Drafts passed 12 → 13 accented-name pairs, 30 → 29 plain-name pairs, 24 → 24 missing-city pairs and 24 → 24 missing-friend pairs. Each category contains 32 pairs.

The [6.9 test](../v69/span-challenge.mjs) requires the exact Unicode sequence, including decomposed accents. Each category contains 16 pairs. Both writers passed two direct city pairs, two linked city pairs, two corrected city pairs and four missing-city pairs. The missing-friend score rose from three to four. The [renderer](../v69/SPANS.md) can copy the original name and city into a checked answer. If a link is missing it can copy the known name into a specific question. A question remains unverified.

## Controls and limits

The two writers each ran with the reviewed 6.9 reader and the 7.0 reader in mode D. Switching the reader alone left all 960 inputs, drafts and displays unchanged on these tests. These examples exercise existing memory behavior. The [main study](BENCHMARK.md) covers the new conversational routing. Changing the writer changed 346 drafts, ten displays and zero verification decisions.

The archive check matched all 960 freshly decoded 6.9 controls against the earlier study. The audits covered 3,840 records across four writer and reader combinations. For the first 7.0 case in every family, the WebAssembly decoder reproduced all 25 GPU token sequences exactly. The first case was selected regardless of its score. The challenge sets are synthetic and reuse phrases. They do not measure general conversation quality, human preference or long-term retention.

## Reproduce

Run from the site root with a fresh output directory and the installed 6.9 and 7.0 writers. The GPU comparison uses batches of 32. Use `cpu` in place of `cuda:0` for a slower run.

```powershell
$v = "experiments/recall-six/v70"
$d = "../recall70-work/memory-replay"
python -B "$v/../v68/copy-cases.py" "$d/copy"
node "$v/../v69/span-challenge.mjs" "$d/spans"
node "$v/../v68/topic-challenge.mjs" "$d/topics"
node "$v/topic-inputs.mjs" "$d/topics"
node "$v/copy.mjs" "$d/copy" $v cuda:0
node "$v/copy.mjs" --spans "$d/spans" $v cuda:0
node "$v/topic-bench.mjs" "$d/topics" $v cuda:0
node "$v/copy-audit.mjs" "$d/copy" $v
node "$v/copy-audit.mjs" "$d/spans" $v
node "$v/topic-audit.mjs" "$d/topics" $v
```

When the previous output folders are available, run `node "$v/auxiliary-archive.mjs" $d ../recall69-work` to check the control traces. This writes `topics/archive.json`. Each study writes `run.json`, `inputs.jsonl`, `scores.json` and `audit.json`. In topic files, `off` means the previous reader and `on` the current reader. In name and city files, the equivalent labels are `old` and `new`. The writer is identified separately by `v69` or `v70`. The unchanged 6.9 span challenge retains its historical design metadata. The current run manifest records the actual writer hashes and reader code.
