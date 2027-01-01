# Recall 7.1 memory checks

Recall 7.1’s writer asked a question about the right earlier hobby in **16 of 16 pairs**, up from 2 with 7.0. The 7.1 writer still had trouble spelling names and knowing when to withhold a reply. On these older, structured tests the application’s checks brought both versions to **480 of 480 pairs**. The [informal English test](wild/RESULTS.md) found a different pattern, including six verified answers based on outdated messages.

## How to read the results

Each pair changes one detail in the user’s conversation. Both replies must pass for the pair to count. The draft is the writer’s greedy output on the reader’s prompt. The checked display can use the original wording from a cited message, ask a question or decline to answer. We tested the frozen readers before the separate [follow-up change for missed corrections](wild/RESULTS.md#follow-up-after-seeing-the-results).

| Task | Pairs | 7.0 draft | 7.1 draft | 7.0 display | 7.1 display |
|---|---:|---:|---:|---:|---:|
| Earlier hobby, original 6.7 test | 32 | 32 | 32 | 32 | 32 |
| Supported topics and preferences | 96 | 80 | 95 | 96 | 96 |
| Withhold or clarify unsupported topics | 64 | 0 | 3 | 64 | 64 |
| Name, city and missing-link wording | 128 | 90 | 89 | 128 | 128 |
| Exact Unicode spelling and wording | 80 | 14 | 14 | 80 | 80 |
| Withhold or clarify unsupported cities | 80 | — | — | 80 | 80 |

The last test requires the application’s evidence state. There is no comparable draft score. Across the 160 individual unsupported city requests, the phrase “lives in” appeared in 110 older drafts and 101 newer drafts. A phrase match alone does not tell us whether a draft asserted a fact. Neither application verified any unsupported city in this test.

## What changed in the drafts?

The 7.1 writer passed 16 supported topic pairs that 7.0 missed and lost one pair. The net change was +15.63 percentage points. A paired bootstrap with 10,000 resamples gave a 95% interval from +8.33 to +23.96 points on these examples.

| Supported topic task | 7.0 out of 16 | 7.1 out of 16 |
|---|---:|---:|
| First activity | 16 | 16 |
| Previous activity | 16 | 16 |
| Current activity after a change | 16 | 16 |
| Current preference | 14 | 16 |
| Earlier preference | 16 | 15 |
| Ask one question about the first activity | 2 | 16 |

For example, in followup68-000, side 1, the older writer asked “What would you like to try next?” The new writer asked “What do you enjoy about glass blowing?” On past68-002, side 1, it confused rock painting and sand painting. The checked response recovered “You used to like sand painting.”

The earlier hobby task uses its own [6.7 scoring rules](../v67/eval/score.mjs). Counting it with the supported topic tasks gives 256 individual replies. Both readers supplied matching source offsets for every one. The display kept 255 of the new drafts word for word, up from 233. On all 128 unsupported topic turns the display intervened for both writers. The three new draft passes came from ambiguous cases.

## Names, spelling and source copying

The [6.8 spelling test](../v68/copy-cases.py) allows Unicode normalization, apostrophe variants, surrounding whitespace and one final punctuation mark. Each group has 32 pairs. Accented names fell from 13 to 11 passes, plain names rose from 29 to 32, missing cities fell from 24 to 22 and missing friends held at 24.

The [6.9 spelling test](../v69/span-challenge.mjs) requires exact Unicode sequences, including decomposed accents. Both writers passed two direct city pairs, two linked city pairs, two corrected city pairs, four missing-city pairs and four missing-friend pairs. Each group has 16 pairs. In spans69-direct-000, side 0, the new writer wrote “Róisín Kelly lives in Sèo Paulo.” The [source copying step](../v69/SPANS.md) restored “Róisín Kelly lives in São Paulo.” When a link was missing the application could ask for it using a known name. These questions remained unverified.

## Checks and limits

The study crossed each packed writer with each reader in mode D. Changing only the reader left all 960 inputs, drafts and displays unchanged. This means we can attribute the draft differences on these tasks to the writer. Changing the writer changed 364 drafts, 21 displays and zero verification decisions. See the [conversation benchmark](BENCHMARK.md) for tasks that exercise the new reader.

The audit covered all 3,840 records. The new 7.0 control run matched all 960 archived records. The first 7.1 case in each of 25 families was replayed in WebAssembly and reproduced every GPU token exactly. The examples are synthetic and reuse phrases. These scores cannot establish how well the model understands an open-ended conversation or detects indirect corrections.

## Reproduce

Run from the site root with both writers installed. Start with a fresh output directory. The GPU comparison uses batches of 32. The slower CPU command uses cpu in place of cuda:0.

~~~powershell
$v = "experiments/recall-six/v71"
$d = "../recall71-work/memory-replay"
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
~~~

With the earlier output folders available, compare the freshly decoded controls to the archive.

~~~powershell
node "$v/auxiliary-archive.mjs" $d ../recall70-work
~~~

The archive command writes topics/archive.json. Each study also writes run.json, inputs.jsonl, scores.json and audit.json. The reader labels are off and on in the topic study and old and new in the other two. The writer IDs are v70 and v71. The original 6.9 challenge retains its historical metadata. For the actual reader and writer hashes use the current run manifest.
