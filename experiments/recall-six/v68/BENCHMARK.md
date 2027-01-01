# Recall 6.8 conversation and memory study

## What we measured

Recall 6.8 produced correct drafts on both sides of **487 of 500** Combined factual pairs, up from 483. The paired difference was +0.8 percentage points, with a 95% interval of +0.2 to +1.6. All four changes were gains. After checking, both versions answered all 500 pairs correctly. The same totals held with the app reader. Counting every unresolved draft as correct would yield 491 and 488 respectively.

The new writer passed 100 polarity, 100 role, 89 reference, 99 visible and 99 reset pairs, each out of 100. The draft gains depend on what the reader supplies. Under the original controls, modes A and B each lost six pairs while C gained three. These scores offer little evidence about answering factual questions without the right evidence.

**Topic recall needed the new reader.** In the 6.7 callback test, changing only the writer left draft accuracy at 9 of 32 pairs. Changing only the reader raised it to 15. Together they reached 32. The new reader also let the checker recover all 32 displayed pairs with the old writer.

**The writer followed some conversational cues more often.** It passed 32 of 32 mood contrasts and 32 of 32 contrasts about asking another question versus pausing. With the old writer those scores were 0 and 2. These are lexical checks. The newer writer asked a question in all 64 mood responses and mentioned an activity cue in just three. In the suggestion-versus-listening test, no pair passed on the drafts. The writer handled 32 quiet requests but missed all 32 requests for a single topical suggestion. Instruction repairs brought the displayed score to 28 pairs.

**More replies passed the topic and freshness test, but repetition persisted.** In independent chat, the previous model passed 9 of 40 turns. The new one passed 13 on drafts and 12 on displays. With common histories the displayed score went from 6 to 11. Both versions had 15 topical displays in the independent chats. The number of distinct normalized displays there fell from 37 to 35. Near repeats increased from one to two and sign-offs from one to three.

Across the 256 new challenge turns there were 67 unique displayed strings in 6.7 and 53 in 6.8. “I’m here with you.” appeared 64 times, accounting for a quarter of the newer displays. The fresh mood and pause results show how a small set of phrases can satisfy a test while still feeling repetitive.

The scorecard retains the frozen study. We evaluated later reader adjustments separately in the replay below.

## Study design

We compare the end of 6.7, including its final display corrections, with 6.8. The full study uses the original 500 Combined (D) pairs as its primary test. Changing a detail in the history changes the right answer while keeping the question fixed. Both drafts must be correct for the pair to pass. Unresolved cases count as failures. The upper bound counts every unresolved draft as correct. Checked replies are scored separately.

| Column | Reader and display | Writer |
|---|---|---|
| Previous | Released 6.7 | 6.7 |
| Writer only | Released 6.7 | 6.8 |
| Reader only | 6.8 | 6.7 |
| Both | 6.8 | 6.8 |
| Guard off | 6.7 without its recent sign-off and question display corrections | 6.8 |

The original modes A–D have a fixed reference reader. The second Combined pass uses the app reader. All fixed comparisons within a reader check the exact input tokens, supplied history and evidence. The new reader may change the evidence for a topic question, suggest a specific missing detail or handle a short greeting. A supported reply can come from the checker even when the learned draft missed its target. Topic recovery from a cue does not prove the writer searched memory on its own.

The conversation study uses the same 88 scripted sessions and 220 turns as before. In **same history**, all variants see the same 6.5 Compact replies. In **own history**, each variant sees its own earlier displayed replies. The 90 context statements have no answer target. We score the remaining 130 turns individually. The 40 open conversation turns require a topic word, enough content and at least one fresh word. That proxy can miss a good, short response.

We use 10,000 paired bootstrap samples of complete worlds with seed 62905 for the primary interval. We report the 2.5th and 97.5th percentiles. All changes beyond the original Combined test are exploratory. Recurrent templates and a single training run limit interpretation.

## New conversational contrasts

The 256 final turns were frozen before training with SHA-256 `97276f74ea38864d3ce67a71daa92f95d8e1d7b310dd80b4fec7854575f6292b`. Each pair contrasts two requests or situations following two or three short exchanges. There are 32 pairs per family based on 16 activities. Both sides must pass, with no verbatim repetition of an earlier assistant turn or unexpected sign-off.

| Family | What should change? | Automatic cues |
|---|---|---|
| Mood | Pride versus disappointment about the same activity | Acknowledges the right feeling without a word from the opposing list |
| Change | Which of two activities the speaker wants to discuss now | Mentions the requested topic without mentioning the rival and asks at most one question |
| Space | One practical suggestion versus listening quietly | One short topical idea without a question, or brief support without advice or questions |
| Echo | Ask a different question versus stop asking | One topical question without advice, or a short response with no questions or advice |

The audit tracks exact repetitions after case and punctuation normalization, common three-word openings and near repeats. A near repeat requires at least four reply words and a Dice similarity of 0.75 or higher between sets of adjacent word pairs in the reply and an earlier assistant turn. We also compare the two replies in each contrast. An identical reply across changed requests is a warning sign. Many distinct strings can still repeat a single sentence pattern.

| 64 displays per family | Distinct replies, 6.7 → 6.8 | Distinct openings, 6.7 → 6.8 | Most common reply count, 6.7 → 6.8 |
|---|---:|---:|---:|
| Mood | 18 → 10 | 3 → 3 | 27 → 25 |
| Change | 37 → 30 | 10 → 10 | 4 → 4 |
| Space | 17 → 17 | 8 → 8 | 32 → 32 |
| Echo | 6 → 19 | 6 → 4 | 31 → 32 |

Five of 64 older mood displays used a cue from the opposing mood list. None of the newer ones did. The new model repeated an earlier assistant reply verbatim on one change-of-subject turn. The older model repeated none in those 64 turns.

## Full scorecard

Each cell lists successful **draft / checked** pairs or turns, out of the count in the third column. A dash indicates that this comparison does not apply. Mode A has no checker.

| Suite | Task | Count | Previous | Writer only | Reader only | Both | Guard off |
|---|---|---:|---:|---:|---:|---:|---:|
| Original | A | 500 pairs | 147 / – | 141 / – | – | – | – |
| Original | B | 500 pairs | 172 / 25 | 166 / 25 | – | – | – |
| Original | C | 500 pairs | 385 / 400 | 388 / 400 | – | – | – |
| Original | D | 500 pairs | 483 / 500 | 487 / 500 | – | – | – |
| App D | D | 500 pairs | 483 / 500 | 487 / 500 | 483 / 500 | 487 / 500 | – |
| 6.4 | names | 100 pairs | 88 / 100 | 95 / 100 | 88 / 100 | 95 / 100 | – |
| 6.4 | wording | 100 pairs | 85 / 71 | 86 / 71 | 81 / 71 | 74 / 71 | – |
| 6.4 | intent | 100 pairs | 58 / 92 | 63 / 92 | 58 / 92 | 63 / 92 | – |
| 6.4 | reasoning | 100 pairs | 92 / 100 | 94 / 100 | 92 / 100 | 94 / 100 | – |
| 6.4 | narrative | 100 pairs | 72 / 100 | 77 / 100 | 72 / 100 | 77 / 100 | – |
| 6.5 | binding | 32 pairs | 16 / 32 | 22 / 32 | 16 / 32 | 22 / 32 | – |
| 6.5 | ambiguity | 32 pairs | 4 / 32 | 2 / 32 | 4 / 32 | 2 / 32 | – |
| 6.5 | social | 32 pairs | 29 / 32 | 30 / 32 | 29 / 32 | 30 / 32 | – |
| 6.5 | retention | 32 pairs | 32 / 32 | 32 / 32 | 32 / 32 | 32 / 32 | – |
| 6.6 | farewell | 32 pairs | 23 / 31 | 24 / 32 | 23 / 31 | 24 / 32 | – |
| 6.6 | request | 32 pairs | 28 / 32 | 29 / 29 | 28 / 32 | 29 / 29 | – |
| 6.6 | rephrase | 32 pairs | 23 / 27 | 26 / 27 | 23 / 27 | 26 / 27 | – |
| 6.6 | path | 32 pairs | 21 / 32 | 24 / 32 | 21 / 32 | 24 / 32 | – |
| 6.7 | pivot | 32 pairs | 32 / 32 | 30 / 32 | 32 / 32 | 30 / 32 | – |
| 6.7 | callback | 32 pairs | 9 / 16 | 9 / 15 | 15 / 32 | 32 / 32 | – |
| 6.7 | interrupt | 32 pairs | 30 / 30 | 32 / 32 | 30 / 30 | 32 / 32 | – |
| 6.7 | ending | 32 pairs | 23 / 32 | 29 / 31 | 23 / 32 | 29 / 31 | – |
| 6.8 | mood | 32 pairs | 0 / 0 | 32 / 32 | 0 / 0 | 32 / 32 | – |
| 6.8 | change | 32 pairs | 31 / 31 | 31 / 31 | 31 / 31 | 31 / 31 | – |
| 6.8 | space | 32 pairs | 0 / 28 | 0 / 28 | 0 / 28 | 0 / 28 | – |
| 6.8 | echo | 32 pairs | 2 / 2 | 32 / 32 | 2 / 2 | 32 / 32 | – |
| Same history | social | 40 turns | 6 / 6 | 12 / 11 | 6 / 6 | 12 / 11 | 12 / 11 |
| Same history | control | 24 turns | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 |
| Same history | novel | 48 turns | 45 / 36 | 44 / 36 | 45 / 36 | 44 / 36 | 44 / 36 |
| Same history | long | 18 turns | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 |
| Own history | social | 40 turns | 9 / 9 | 13 / 12 | 9 / 9 | 13 / 12 | 13 / 12 |
| Own history | control | 24 turns | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 |
| Own history | novel | 48 turns | 45 / 36 | 44 / 36 | 45 / 36 | 44 / 36 | 44 / 36 |
| Own history | long | 18 turns | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 |

## Reader follow-up

On 42 of the older wording turns the answer was present in the conversation, but the reader failed to parse the phrasing. The new missing-detail cue prompted an unnecessary follow-up. On those turns the writer gave six correct drafts with the cue and 29 without it. The checked display withheld the answer either way.

The follow-up reader suppresses that cue when the user has already mentioned the subject of a direct query. It also addresses withdrawn preferences and premature sign-offs after a preference. Its SHA-256 is `7b00ecc5097911c361750e24046be66be56a2b5410cdb03e355936e1bf9307f5`. Replaying **3,464 app records** changed exactly the 42 wording turns. Their new token sequences matched the writer-only comparison. Draft accuracy across the 100 wording pairs rose from 74 to 86, compared with 85 in 6.7. The checked score remained 71. Verification flags were unchanged. The reader still needs to extract the previously missed facts.

The Combined pass, both conversation rollouts and every other challenge returned identical inputs, generated drafts and displays. This replay checks behavior on known examples. It cannot measure how often the preference cases would improve in new conversations.

## Human review

**No human ratings have been collected.** These tests were written for controlled comparison. They are not transcripts of public chats. Tone, relevance and repetition cues can miss paraphrases, conflate politeness with empathy or reward inserting a keyword.

The audit creates a separate `social-pairs.jsonl` for blind side-by-side review of all 256 new turns and 40 matched-history conversation turns. Each version appears on the left 148 times. Give independent raters copies of this sheet, keeping `social-key.jsonl` private. Judge which reply addresses the user's immediate request, fits their mood and context, and avoids unnecessary repetition. Mark `relevance`, `context`, `repetition` and overall `preference` as `left`, `right`, `tie` or `both-poor`. For repetition, choose the less repetitive reply. Preserve the prompts and reply text. After locking judgments, run `node "$v/eval/ratings.mjs" "$o" reviewer1.jsonl reviewer2.jsonl` to see individual counts and exact agreement. An additional 1,888 single-reply forms in `blind.jsonl` cover all editions of the social probes plus the independent rollouts.

## Reproduce

All 22,296 main records completed with no stale responses, generation errors, overflow flags or answers marked incorrectly verified by the automated checks. The 7,208 comparable archived 6.7 records reproduced their original token IDs, history, evidence, generated replies and checks. The installed WASM decoder matched the PyTorch output tokens and text on 21 sampled cases. This spot check includes one shortened path and the first example from each new social family.

The overlap audit compared 5,271 distinct input token sequences, including the additional topic and copying studies, against the 6.6, 6.7 and 6.8 dialogue training files and development split. There were zero exact or normalized full-prompt overlaps. After replacing likely names and places with a common marker, matches numbered 4, 63 and 287 respectively in those training files. No new social probe's last user turn matched a normalized training or development utterance, including final questions with leading cues removed. No normalized question of at least four words appeared verbatim in the sampled prose. The new training and development sets shared zero exact and two normalized complete prompts. These checks cannot exclude shared structures, templates or exposure outside these files.

The tested writer is a 62,546,944-byte ternary file with SHA-256 `0ed117b195b91195ed745607bab56d1ef7483a6cdc8b9458e60a16b542814537`. Training ended at the planned 985th update. No held-out result selected a checkpoint. The 240-record CPU smoke test completed without generation errors. The full evaluation uses the packed exports through PyTorch 2.11.0+cu128 with Python 3.11.6 and Node 24.19.0. Greedy decoding on an RTX 5090 has a 96-token limit and TF32 disabled. The control cache used batches of 48. New requests used batches of 16 to limit memory.

Run from the site root. Use fresh output directories. The full study can use the installed 6.8 writer, or the identical pre-install export via `--writer ../recall68-work/train/learned`. The WASM check requires the installed 6.8 writer. To skip the historical trace comparison, omit the archive directory from the audit command.

```powershell
$v = "experiments/recall-six/v68"
$o = "../recall68-work/eval/replay"
node "$v/benchmark.mjs" --smoke --device cpu --out "$o-smoke"
node "$v/eval/precompute.mjs" ../recall67-work/eval "$o-cache" cuda:1
node "$v/benchmark.mjs" --full --device cuda:1 --batch 16 --cache "$o-cache" --out "$o"
node "$v/eval/audit.mjs" "$o" ../recall67-work/eval
node "$v/eval/parity.mjs" "$o"
node "$v/eval/review.mjs" "$o" "$o-followup"
python -B "$v/eval/check_data.py" ../recall68-work/data "$o" --history ../recall67-work/data ../recall66-work/data --topics ../recall68-work/topics --copy ../recall68-work/copy
```

The cache is optional. To run without it omit the precomputation command and `--cache`. Cached outputs use the old writer and exact token IDs, bound to hashes for its packed weights, challenge, decoder, device and outputs. The overlap command expects each optional auxiliary study's `challenge.jsonl` and `inputs.jsonl`. Omit the corresponding flag to audit just the main benchmark. To recreate the pre-training input check, generate a separate folder with `node "$v/eval/protocol.mjs" "$o-frozen"`, then `node "$v/eval/inputs.mjs" ../recall67-work/eval "$o-frozen"` and use `"$o-frozen" --prior` in place of the results folder for the overlap command.

The study saves raw tokens, texts, source evidence, flags, grades and per-suite summaries. The audit checks historical agreement and conversation histories, then writes `tables.md`, `legacy-pairs.jsonl` and `audit.json`. Use `--resume` only with unchanged inputs in an interrupted run. Smoke results test execution only.

The follow-up runs the reviewed app on the same cases in its own directory. The script verifies source and model hashes, rebuilds each turn, reuses drafts only for identical token IDs and decodes unseen inputs on the CPU. It records input, display and grade differences in `changes.jsonl`.
