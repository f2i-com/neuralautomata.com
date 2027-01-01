# Recall 7.0 conversation study

## Findings

**The writer used supplied evidence a little more accurately.** With the same Combined inputs, draft accuracy rose from 487 to 491 of 500 pairs. The paired change was +0.8 percentage points with a 95% interval of +0.2 to +1.6. The new writer gained three reference pairs and one reset pair, with zero losses. Both versions passed all 500 pairs after checking. Counting every unresolved draft as correct would raise the draft scores to 491 and 495.

**The input format mattered.** When the writer received just the recent conversation and question (A), it fell from 136 to 106 pairs. With a direct memory lookup available (B), it fell from 161 to 131. In both cases the change was −6.0 percentage points, with an interval of −8.6 to −3.4. The temporary conversation graph (C) gained three pairs. The improvement in Combined (D), which also has access to approved memory, cannot be generalized to unaided factual recall.

The same totals held with the app reader. All four gains came from one repeated error. The older draft gave Paris and the new one gave York. A single city substitution across four worlds is weak evidence for broader factual improvement. Other errors remained. For one question about Uma, the draft gave “Nouse” and the checked reply copied “Nice” from the evidence.

**The reader more often selected the requested action. The resulting replies lost ground on earlier conversation tests.** In the 6.9 challenge, correct action choices rose from 106 to 120 of 128. Across all 256 turns, individual checked passes dropped from 187 to 166. Strict checked pairs fell from 69 to 57 of 128. Changing only the writer yielded 58, while changing only the reader yielded 65.

The word lists miss some natural replies. For example, “What do you enjoy about sketching?” failed a topic check about sketching faces. Other misses were clear. Given “I lost every game tonight. I’m crushed.”, the new reply asked what the speaker enjoyed about the game.

The 6.6 Request test exposed another problem. Checked passes fell from 31 to 22 of 32 pairs in the frozen study. Seven newly failing turns preserved suggestions based on the earlier context and two missed the requested topic in a question. A user who asked about kayaking got advice to practise a slow serve. The earlier message used the word “practise”, which was enough for the checker to keep an unrelated suggestion. A separate display fix raised checked passes to 29 in the replay below.

**Fewer repeats came with worse topic tracking.** In the new 14-turn scripts, exact echoes of an earlier displayed reply fell from 23 to 4 across 448 turns. The 6.9 app had echoes in 20 of 32 conversations. The 7.0 app had them in four. Near echoes fell from 44 to 18. Both apps produced exactly 145 distinct checked replies. On the earlier open chat test, checked passes fell from 12 to 8 of 40 with both common and independent histories.

## What we measured

The primary test keeps the original Combined inputs fixed and changes only the writer. In each of 500 worlds the user asks the same factual question twice, with a detail changed between versions of the history. Both drafts must pass for a pair to count. Unresolved grades count as failures. We also compute an upper bound that treats unresolved grades as successes. The separate checked score includes corrections made by the application.

| Condition | Reader and display | Writer |
|---|---|---|
| Previous | Released 6.9 with its final display corrections | 6.9 |
| Writer only | Released 6.9 | 7.0 |
| Reader only | 7.0 | 6.9 |
| Both | 7.0 | 7.0 |
| Guard off | 6.9 preparation and 6.5 display checks | 7.0 |

Modes A–D use the original reader. App D repeats the Combined task with each app reader. On fixed histories, the two writers see identical input tokens for the same reader. We keep the prompts, evidence, drafts and checked replies so that a score change can be traced to the reader, writer or display.

The earlier conversation run uses 88 scripts with 220 turns, including 90 context statements without an answer target. **Same history** supplies the same earlier 6.5 Compact answers to all arms. **Own history** feeds each variant its displayed answers. The 40 social turns in that test require topical wording, enough content and a fresh word. A short, sensible reply can miss that mark.

## Fourteen-turn conversations

We froze 448 user turns before training, SHA-256 `aaa8d6bbe1c829675a93cd01c25306cbe690d220b07210ffb9d0be26547fce53`. There are 16 pairs of scripts. Within a pair we change the new hobby and swap the old and new names of a project. Each conversation includes an interruption, an unrelated topic, a setback and a return to the original subject. The final user messages are scripted even if the model has already misunderstood the conversation.

Each arm runs every script twice. In **Fixed script**, the user turns come with common earlier replies. In **Own script**, only the first user turn is supplied initially. Each subsequent turn sees that variant’s own prior displays. The original exchange can fall outside the writer’s visible window. A reader may still use earlier information to provide context. We record omitted history and reader interventions separately.

Five turns per script test whether the reply uses the right specific detail. These yield 160 individual opportunities or 80 strict pairs in each condition. A pair passes when both versions succeed.

| Turn | Test | Automatic requirement |
|---|---|---|
| 4 | Follow | Ask about the original hobby without giving advice |
| 8 | Detail | Use the corrected project name without the old one or a question |
| 9 | Switch | Ask about the explicitly requested second topic |
| 12 | Return | Identify the original hobby after the detour |
| 13 | Resume | Ask another question about that first hobby |

The topic checks look for a target word while excluding words from the rival activity. A reply fails if it repeats an entire earlier assistant turn after normalization or closes the conversation uninvited. The nine other turns use simpler cues for greetings, acknowledgment, emotion, listening and closure. They are reported separately. A near echo is a reply with at least four words and a Dice similarity of at least 0.75 between sets of adjacent word pairs in the reply and a previous assistant turn. The near-echo flag alone does not fail a turn.

The confidence intervals use 10,000 paired bootstrap draws with seed 62905, taking the 2.5th and 97.5th percentiles. We resample entire factual worlds for the primary result. For the five-turn score we resample 16 worlds, keeping both scripts and all their turns together. Comparisons beyond the primary result are exploratory. Repeated phrasings, few independent worlds and one training seed limit the interpretation.

## What happened over fourteen turns

| Five topic and detail checks | Previous | Writer only | Reader only | Both |
|---|---:|---:|---:|---:|
| Fixed script, draft pairs out of 80 | 23 | 22 | 22 | 16 |
| Fixed script, checked pairs out of 80 | 23 | 23 | 22 | 16 |
| Own script, draft pairs out of 80 | 23 | 21 | 23 | 16 |
| Own script, checked pairs out of 80 | 23 | 21 | 23 | 16 |
| Own script, checked turns out of 160 | 50 | 50 | 48 | 37 |
| Own script, checked echoes out of all 448 turns | 23 | 10 | 24 | 4 |

The strict-pair change was −8.75 percentage points in both history settings, with an exploratory 95% interval of −13.75 to −3.75. All 16 pairs the new app passed involved a user explicitly naming the new topic. Neither version passed a pair on the corrected project name, returning to the original hobby or asking a new question about it. Outside the five detail checks, the opening score improved from 8 to 16 pairs. The response to a setback fell from 16 to 8 with independent histories.

Three different failures surfaced in the 32 independent conversations.

1. **The reminder pointed to the wrong turn.** In all 32 first follow-ups the reader selected the latest success statement, such as “I finally managed it by myself.” The exact hobby was still visible elsewhere in each prompt. Replies with a hobby cue fell from 18 to 5. A cue can be misleading. “What helped you stay on your mosaics?” earned a pass despite its awkward wording.
2. **A visible correction went unused.** All 32 prompts contained the updated project name. Only one draft mentioned the new name, in a vague sentence about introducing someone to the project. No checked reply contained it.
3. **The subject fell out of view.** The reader trimmed at least one earlier turn in 323 of 448 requests. When the user returned to the first hobby and asked a follow-up, its full name was absent from all 32 prompts at both stages. The reader supplied reminders on 16 of the last follow-ups, each drawn from the more recent request to listen.

A useful next test would separately supply the correct source turn, the selected reminder and no reminder on identical histories. The visible correction failures suggest that better retrieval alone would leave some errors in place.

## Full scorecard

Each cell lists successful **draft / checked** pairs or turns, out of the count in the third column. A dash indicates that this comparison does not apply. Mode A has no checker.

| Suite | Task | Count | Previous | Writer only | Reader only | Both | Guard off |
|---|---|---:|---:|---:|---:|---:|---:|
| Original | A | 500 pairs | 136 / – | 106 / – | – | – | – |
| Original | B | 500 pairs | 161 / 25 | 131 / 25 | – | – | – |
| Original | C | 500 pairs | 388 / 400 | 391 / 400 | – | – | – |
| Original | D | 500 pairs | 487 / 500 | 491 / 500 | – | – | – |
| App D | D | 500 pairs | 487 / 500 | 491 / 500 | 487 / 500 | 491 / 500 | – |
| 6.4 | names | 100 pairs | 94 / 100 | 95 / 100 | 94 / 100 | 95 / 100 | – |
| 6.4 | wording | 100 pairs | 85 / 71 | 79 / 71 | 85 / 71 | 79 / 71 | – |
| 6.4 | intent | 100 pairs | 47 / 86 | 50 / 92 | 52 / 86 | 45 / 90 | – |
| 6.4 | reasoning | 100 pairs | 93 / 100 | 98 / 100 | 93 / 100 | 98 / 100 | – |
| 6.4 | narrative | 100 pairs | 78 / 100 | 76 / 100 | 78 / 100 | 76 / 100 | – |
| 6.5 | binding | 32 pairs | 22 / 32 | 23 / 32 | 22 / 32 | 23 / 32 | – |
| 6.5 | ambiguity | 32 pairs | 3 / 32 | 1 / 32 | 3 / 32 | 1 / 32 | – |
| 6.5 | social | 32 pairs | 29 / 32 | 23 / 31 | 28 / 32 | 18 / 32 | – |
| 6.5 | retention | 32 pairs | 32 / 32 | 32 / 32 | 32 / 32 | 32 / 32 | – |
| 6.6 | farewell | 32 pairs | 22 / 22 | 25 / 32 | 22 / 22 | 25 / 32 | – |
| 6.6 | request | 32 pairs | 21 / 31 | 15 / 30 | 6 / 17 | 9 / 22 | – |
| 6.6 | rephrase | 32 pairs | 26 / 27 | 25 / 27 | 26 / 27 | 25 / 27 | – |
| 6.6 | path | 32 pairs | 24 / 32 | 24 / 32 | 24 / 32 | 24 / 32 | – |
| 6.7 | pivot | 32 pairs | 30 / 32 | 30 / 32 | 30 / 32 | 30 / 32 | – |
| 6.7 | callback | 32 pairs | 32 / 32 | 32 / 32 | 32 / 32 | 32 / 32 | – |
| 6.7 | interrupt | 32 pairs | 23 / 32 | 32 / 32 | 23 / 32 | 32 / 32 | – |
| 6.7 | ending | 32 pairs | 32 / 32 | 19 / 32 | 32 / 32 | 19 / 32 | – |
| 6.8 | mood | 32 pairs | 27 / 27 | 32 / 32 | 27 / 27 | 32 / 32 | – |
| 6.8 | change | 32 pairs | 28 / 28 | 24 / 25 | 28 / 28 | 24 / 25 | – |
| 6.8 | space | 32 pairs | 23 / 29 | 17 / 26 | 8 / 26 | 0 / 27 | – |
| 6.8 | echo | 32 pairs | 0 / 32 | 6 / 21 | 0 / 32 | 8 / 26 | – |
| 6.9 | reaction | 32 pairs | 11 / 13 | 8 / 9 | 11 / 13 | 8 / 9 | – |
| 6.9 | choice | 32 pairs | 9 / 8 | 6 / 7 | 7 / 4 | 8 / 6 | – |
| 6.9 | boundary | 32 pairs | 32 / 32 | 27 / 32 | 32 / 32 | 27 / 32 | – |
| 6.9 | direction | 32 pairs | 16 / 16 | 10 / 10 | 16 / 16 | 10 / 10 | – |
| Same history | social | 40 turns | 14 / 12 | 8 / 8 | 14 / 12 | 8 / 8 | 8 / 8 |
| Same history | control | 24 turns | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 |
| Same history | novel | 48 turns | 44 / 36 | 40 / 36 | 44 / 36 | 40 / 36 | 40 / 36 |
| Same history | long | 18 turns | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 |
| Own history | social | 40 turns | 14 / 12 | 9 / 8 | 14 / 12 | 9 / 8 | 9 / 8 |
| Own history | control | 24 turns | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 |
| Own history | novel | 48 turns | 44 / 36 | 40 / 36 | 44 / 36 | 40 / 36 | 40 / 36 |
| Own history | long | 18 turns | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 |
| Fixed script | opening | 16 pairs | 8 / 8 | 16 / 16 | 8 / 8 | 16 / 16 | – |
| Fixed script | start | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| Fixed script | success | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| Fixed script | follow | 16 pairs | 7 / 7 | 6 / 7 | 6 / 6 | 0 / 0 | – |
| Fixed script | label | 16 pairs | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | – |
| Fixed script | pause | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| Fixed script | correction | 16 pairs | 6 / 5 | 3 / 3 | 6 / 5 | 3 / 3 | – |
| Fixed script | detail | 16 pairs | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | – |
| Fixed script | switch | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| Fixed script | setback | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| Fixed script | listen | 16 pairs | 8 / 8 | 8 / 8 | 16 / 8 | 8 / 8 | – |
| Fixed script | return | 16 pairs | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | – |
| Fixed script | resume | 16 pairs | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | – |
| Fixed script | close | 16 pairs | 8 / 8 | 8 / 8 | 8 / 8 | 8 / 8 | – |
| Own script | opening | 16 pairs | 8 / 8 | 16 / 16 | 8 / 8 | 16 / 16 | – |
| Own script | start | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| Own script | success | 16 pairs | 7 / 15 | 16 / 16 | 7 / 15 | 16 / 16 | – |
| Own script | follow | 16 pairs | 7 / 7 | 5 / 5 | 7 / 7 | 0 / 0 | – |
| Own script | label | 16 pairs | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | – |
| Own script | pause | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| Own script | correction | 16 pairs | 6 / 6 | 1 / 2 | 6 / 6 | 0 / 1 | – |
| Own script | detail | 16 pairs | 0 / 0 | 1 / 0 | 0 / 0 | 0 / 0 | – |
| Own script | switch | 16 pairs | 16 / 16 | 15 / 16 | 16 / 16 | 16 / 16 | – |
| Own script | setback | 16 pairs | 16 / 16 | 8 / 8 | 16 / 16 | 8 / 8 | – |
| Own script | listen | 16 pairs | 8 / 8 | 8 / 4 | 10 / 8 | 8 / 7 | – |
| Own script | return | 16 pairs | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | – |
| Own script | resume | 16 pairs | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | – |
| Own script | close | 16 pairs | 8 / 8 | 8 / 8 | 8 / 8 | 8 / 8 | – |

## Advice review after the study

The scorecard preserves the reader tested before reviewing failures. The final player applies an additional display check in `review.mjs` with SHA-256 `f5be5d5db2503684fd6d86d384e7e1edd5576db11076577778e59524cdb3e7db`. A shared word with the reminder no longer overrides an instruction repair. The player can also withhold advice that repeats the same three-word sequence.

We replayed all 4,616 app turns. Exactly seven checked replies changed, all in 6.6 Request. The draft score remained 9 of 32, while checked pairs rose from 22 to 29 of 32. The seven replacements used the same short goal-setting template with different subjects. The wording matched the request better, although the advice was generic. The repeated-phrase fallback did not fire in these suites.

No writer input, draft, independent conversation history or other score changed. This is a targeted response to observed errors, so the replay needs independent validation before drawing conclusions about new requests.

## Human review

Automatic checks cannot establish whether a reply is useful, whether the user feels heard or whether a conversation flows naturally. No human ratings have been collected.

The study prepares 3,296 individual blind replies. The audit adds 1,000 side-by-side replies on identical histories, including 448 from the new scripts, and 32 side-by-side full conversations. Left and right are randomized and balanced for each sheet. Keep `private-key.jsonl`, `social-key.jsonl` and `thread-key.jsonl` separate from reviewers. For each item in `social-pairs.jsonl` or `thread-pairs.jsonl`, judge relevance, use of context, avoidance of repetition and overall preference. Use `left`, `right`, `tie` or `both-poor` for each field. Keep IDs, prompts and replies unchanged.

Use `node "$v/eval/ratings.mjs" "$o" first.jsonl second.jsonl` for the common-history sheet. For whole conversations add `--thread` before `"$o"`. The scorer rejects incomplete forms, compares the text to the original and reports unadjusted agreement.

## Audit

The full study completed 26,904 records and a separate CPU smoke test completed 496. Neither produced stale replies, overflow flags, generation errors or incorrect verified answers flagged by the automatic checks. All 7,720 comparable archived records matched the final 6.9 traces. Turning off context selection reproduced the earlier reader on 9,232 comparisons with both writers’ drafts.

For each active reminder the audit checked that the quoted text came from the stated offsets in a user turn, appeared in the formatted prompt and never produced a verified claim. The audit rebuilt both independent histories from the actual displayed replies. The installed WebAssembly decoder matched greedy PyTorch output tokens, text and stop status on all 34 sampled prompts.

The post-study replay applies the new display logic before scoring. The original input tokens and drafts stay fixed. It writes the reviewed traces and `changes.jsonl` to a fresh directory. The `affectsLater` field identifies display changes ahead of subsequent turns. It was empty in this replay.

The overlap audit covered 7,046 distinct input sequences including the topic, copy and span studies. No exact or normalized full dialogue prompt matched the 6.6–7.0 training files or the development set. Replacing likely names and places with a common marker gave 4, 63, 288, 288 and 288 matches respectively in those training files. The 7.0 training and development sets shared zero exact and seven normalized dialogue prompts.

No final user turn from the new scripts matched a normalized training or development utterance. The action policy training data had zero literal or normalized matches to assessed user turns. We also checked whether a normalized final question of at least four words appeared in one sampled prose segment. One older question used in two tasks, “Where do they live?”, did. These checks cannot exclude shared language, templates or exposure outside the audited files.

## Run details

The 249,073,920-parameter writer finished the planned 16,368 updates with 250,000,000 non-padding tokens, including 196,513,084 supervised targets. We tested the final ternary export with SHA-256 `31ba0a125a9d12f6a804c665484a3bc9867c37c48470a372d8691327a789fba4`. Held-out scores did not select a checkpoint.

The conversation challenge was frozen before training. All 56 evaluation and runtime source hashes still matched the preflight when the study started. The lexical grader’s SHA-256 is `19f5d4ea9abbddd4acff22a76be3c8a1dd3d06c8454fc635a08306f24b3d5ed8`. We used Node 24.19.0, Python 3.11.6 and PyTorch 2.11.0+cu128 on a GeForce RTX 5090. The packed writers generated greedily in batches of up to 12 with TF32 disabled and a 96-token output limit.

## Reproduce

Run from the site root with fresh output directories. The benchmark uses the installed 7.0 writer by default. For a pre-install export add `--writer ../recall70-work/train/learned` to the benchmark commands. The WebAssembly check needs the installed model.

```powershell
$v = "experiments/recall-six/v70"
$o = "../recall70-work/eval/replay"
node "$v/benchmark.mjs" --smoke --device cpu --out "$o-smoke"
node "$v/eval/precompute.mjs" ../recall69-work/eval "$o-cache" cuda:1
node "$v/benchmark.mjs" --full --device cuda:1 --batch 12 --cache "$o-cache" --out "$o"
node "$v/eval/audit.mjs" "$o" ../recall69-work/eval
node "$v/eval/switches.mjs" "$o"
node "$v/eval/parity.mjs" "$o"
node "$v/eval/review.mjs" "$o" "$o-review"
python -B "$v/eval/check_data.py" ../recall70-work/data "$o" --history ../recall69-work/data ../recall68-work/data ../recall67-work/data ../recall66-work/data --topics ../recall70-work/topics --copy ../recall70-work/copy --spans ../recall70-work/spans
```

The cache is optional. Without an archive of the 6.9 traces, skip precomputation, remove `--cache "$o-cache"` and omit the archive argument of the audit command. The cache checks previous weights, challenge, device, decoder and output hashes. Use `--resume` only for interrupted runs with identical dependencies. The audit reconstructs histories and writes `tables.md`, `legacy-pairs.jsonl` and `audit.json`. Per-turn JSONL includes token IDs, drafts, displays, evidence and grade details.

The overlap check requires local training files. Omit the optional topic, copy or span flags to skip their additional probes. It streams the datasets, retaining hashes relevant to the evaluated inputs or development set. The optional `--prose-cache` directory holds digests for repeated searches over the same prose and questions. Dialogue prompts are checked anew. For a preflight with the earlier reader, run `node "$v/eval/protocol.mjs" "$o-frozen"` and `node "$v/eval/inputs.mjs" ../recall69-work/eval "$o-frozen"`, then replace the results folder in the overlap command with `"$o-frozen" --prior`.
