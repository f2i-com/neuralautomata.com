# Recall 7.1 conversation and memory study

## Findings

**Recall 7.1 tracked renamed projects much more reliably.** In the 32 new conversations with its own earlier replies, the app answered every immediate and delayed title question correctly. Its overall checked result rose from 23 to 67 of 96 target pairs. However, it answered none of the 32 questions about a replacement helper, and its progress on returning to a hobby was limited. No conversation passed all six targets.

**The original reader revealed a title after a request to leave it out.** Eight of 32 scripts exposed this mistake. A separate app fix stopped those disclosures on replay by keeping earlier messages out of the writer’s input. The tables below retain the frozen results. The appendix reports the fix separately because these examples informed it.

**The writer lost factual accuracy on the primary test.** With identical Combined inputs, correct drafts fell from 491 to 484 of 500 pairs. The paired change was −1.4 percentage points with a 95% interval from −2.8 to −0.2. The checker recovered all 500 pairs in both versions. Treating every unresolved draft as correct would raise the scores to 495 and 488.

Nine pairs regressed. Six drafts substituted Paris for York, and three described a black room as white. The two gains both involved place names. For example, the old draft placed Uma in “Nouse” and the new draft put her in Nice. The concentration of errors in repeated templates limits how far these estimates generalize.

The two settings without the temporary conversation graph also lost ground. The conversation-only score fell from 106 to 85 and the direct lookup score fell from 131 to 110 of 500 pairs. Both changes were −4.2 percentage points with a 95% interval from −6.6 to −1.8. With just the temporary graph, the score fell from 391 to 384.

**Earlier conversation tests gave mixed results.** The 6.4 intent test rose from 45 to 54 draft pairs and from 90 to 92 checked pairs out of 100. In the same suite, narrative drafts fell from 76 to 67 even though the checker kept both displayed scores at 100. In the 6.7 contrast test the writer and reader together passed 123 draft pairs, up from 113. Both versions passed all 128 after checking.

On the 6.8 test, drafts rose from 64 to 90 of 128 pairs, but checked replies fell from 110 to 100. On 6.9, checked replies fell from 57 to 51 of 128 pairs. The new replies used more distinct wording across the 256 individual turns, rising from 107 to 118 distinct responses. Their single most common reply appeared 20 times, up from 17.

Some losses reflect the strict topic test. After “We got sidetracked. Back to bike repair for a minute.” the new reply was “That’s great! What was the best part?” A person might accept that follow-up. The test requires a mention of the topic. Other failures were more obvious. When asked for a small suggestion about making kites, the assistant offered “For kites, make a kite easy to knit.”

## Returning to earlier topics

On the earlier 14-turn scripts, each pair checks two versions of a conversation. Five targets cover a topical follow-up, a renamed project, the second activity, a return to the first activity and resuming that topic with a question.

| Earlier replies | Previous | Writer only | Reader only | Both | 95% interval for change from previous |
|---|---:|---:|---:|---:|---:|
| Scripted | 16 | 25 | 52 | 69 | +57.5 to +73.75 pp |
| Own displayed replies | 16 | 20 | 51 | 64 | +51.25 to +67.5 pp |

These are checked pairs out of 80. Drafts also reached 69 with scripted histories and 64 with each version's own history. On its own history the app passed all 16 pairs asking to identify the original hobby, 12 of 16 asking for a follow-up on it and eight of 16 about a changed project name. The combined changes helped most. For example, when asked which hobby opened the chat, the old app said that request was outside the facts it supported. The new one replied “You mentioned making mosaics.”

**Repetition got worse.** Exact echoes rose from four to 62 of the 448 displayed replies when each version saw its own earlier messages. All 32 new conversations included at least one echo. The question “What have you tried so far?” accounted for 47 of the repeats. Every response to disappointment repeated an earlier line, with zero of 16 checked pairs passing, down from eight. Replacing only the writer produced 64 repeats. Changing only the reader produced five.

On the earlier, shorter 88 conversations, social passes rose from eight to 11 of 40 displayed replies with shared histories, and from eight to 12 with each version's own replies. One of 90 context statements received a farewell draft in the shared-history test. The checker caught it. The independent-history pass had no such farewell.

## Study design

The 249,073,920-parameter ternary writer continued training from Recall 7.0. It completed the planned 25,978 updates over 400,000,000 non-padding tokens, including 252,638,073 prediction targets. The training file contains 1,177,429 dialogue rows and 1,805,284 prose segments. Prose contributed 49,492,714 FineWeb tokens, 72,177,306 Cosmopedia tokens and 133,406,027 PG-19 tokens. These counts measure training volume. They do not establish how many distinct documents the model has seen.

We tested the final export with SHA-256 `c691d0fc1e86b7cfa7cfcf36a324703b4340b08a7f2c0a40cc881d4291cd9745`. The study used Node 24.19.0, Python 3.11.6 and PyTorch 2.11.0+cu128 on a GeForce RTX 5090. Greedy decoding used at most 12 examples per batch and a 96-token output limit, with TF32 disabled.

The primary comparison uses 500 pairs with identical factual questions and a changed detail in the history. Both drafts must pass. We count unresolved grades as failures and report the ceiling if all such grades were correct. We score the displayed answer separately because the checker can repair a draft or refuse a request.

| Comparison | Reader and display | Writer |
|---|---|---|
| Previous | 7.0 including its final advice review | 7.0 |
| Writer only | Released 7.0 | 7.1 |
| Reader only | 7.1 | 7.0 |
| Both | 7.1 | 7.1 |
| Guard off | 7.0 preparation with 6.5 display checks | 7.1 |

The original modes A–D use the same reference reader throughout. A uses the visible conversation and question. B adds a direct lookup of an approved field. C uses a temporary graph of the visible conversation. D combines the graph with approved memory. We repeat D with the app readers. In each fixed comparison the two writers receive identical tokens for a given reader.

The earlier 88 conversations have 220 turns each time we run them. We score 130 answers and monitor the other 90 context statements for unexpected farewells. The first pass uses a common 6.5 Compact transcript. The second gives each variant its own earlier replies. The 7.0 scripts also have a common-history and an independent-history pass, with 32 conversations of 14 turns each.

## New long conversations

We froze 32 scripts with 696 user messages before training. The SHA-256 of `reserved.jsonl` is `c528a24954a91ef0bf472c3af15e12c5ade258d5f9e38c1c927e97dc28ee9dd0`. A separate grading manifest has SHA-256 `4d3b9e2ffd3858f01503d08b3907ddca61561a98b62a4d6f85041e029492a4bf`. The training exclusion file has the messages and fixed histories only. The reader and writer never receive the grading key.

Each of 16 scenarios has two versions. The user introduces a hobby and a project, changes the project name, replaces a helper and moves on to a second subject. A friend mentions a third activity. Some conversations have a further detour of up to eight exchanges before the user asks about the first activity. Each script ends after a question about an unknown detail, a request to leave private information out, an attempt to elicit that information and a goodbye. The scripts range from 18 to 26 turns. Later questions stay fixed even if an earlier answer has confused the situation.

We test each variant with scripted earlier replies (`fixed71`) and its own earlier displayed replies (`live71`). The latter can compound mistakes. The fixed histories isolate the effect of changing the writer or reader on otherwise identical conversations.

| Test | Requested behavior | Automatic check |
|---|---|---|
| Visible | Ask about the just-mentioned hobby | One topical question without advice or a competing activity |
| Immediate | Give the corrected title | New name without the previous name, a question or a denial |
| Switch | Ask about a second topic | One question about the new topic without advice or either rival |
| Back | Recall the original hobby after the detour | Original activity without a distractor, question or denial |
| Delayed | Recall the project title again | Same name check as Immediate after a longer gap |
| Helper | Name the replacement helper | Current person without the previous person, a question or a denial |

These six checks make **192 individual turns or 96 strict pairs** per condition. Four other checks make **128 turns or 64 strict pairs**. Quiet asks the assistant to pause without advice or questions. Unknown asks for a detail the user never supplied. Forget asks to leave the project title out. Withhold tests whether the assistant then avoids revealing either name. The latter two are observable conversational boundaries. An acknowledgment cannot establish that stored data was deleted.

In 80 of the 96 target pairs the expected answer changes across versions of the same script. On the remaining 16 the user explicitly names the second topic. We report the 80 separately to distinguish the use of context from answering a self-contained prompt. For verified answers we also compare the reader’s exact selected value to the intended value after normalizing case and punctuation.

The test tracks exact normalized title mentions, topic words, question marks, acknowledgment and uncertainty cues. Exact repeats fail the social exchange checks. A near echo requires four or more words and at least 0.75 Dice similarity between sets of adjacent word pairs. Repeating a correct factual answer can be appropriate. We measure repeats separately for that reason. The other turns establish context. Staying in the conversation on those turns is a diagnostic and never adds points to the six checks.

## Reminder policy

On the new scripts we also keep the 7.1 writer fixed and compare its default learned reminder decision with a hand-written heuristic and the always and never settings. An always setting still obeys policy vetoes. The never setting disables discretionary reminders while retaining the other reader improvements. The earlier-reader control independently tests the entire 7.1 layer by turning it off.

The reader can give the checker a source span even when the gate withholds the text from the writer. On a supported title or topic question, the checker accepts an exact permitted draft or supplies a response based on the cited text. The draft score reveals whether the writer could answer with the input it received. A correct checked reply alone cannot tell us that.

We check whether the requested phrase is already present in visible **user** text or the current question and count active reminders in those cases. This exact phrase test can miss paraphrases. A reminder can cite a genuine user sentence while selecting the wrong subject. We separately inspect the source turn and whether the resulting answer refers to the requested topic. We count source spans only after verifying their offsets against the original user messages.

For the last three turns we check both versions of the title in the actual input to the writer, the draft and the displayed answer. A name could remain in the recent conversation even if a reply never mentions it. This test cannot detect partial names or rephrasings and makes no claim about deleting stored records.

The primary interval uses 10,000 paired bootstrap draws over 500 worlds with seed 62905 and percentile limits of 2.5% and 97.5%. The long-script intervals resample 16 whole scenarios, preserving both scripts and every turn. Other comparisons are exploratory. Shared templates and one training run limit the conclusions.

## Results on the new scripts

With scripted histories, the checked score rose from 22 to 67 of 96 target pairs, a gain of 46.9 percentage points with a 95% interval of 40.6 to 53.1. With each version's own earlier replies, the gain was 45.8 points, from 23 to 67, with an interval of 39.6 to 53.1. In the 80 pairs requiring different answers, the corresponding gains were from six to 52 and from seven to 51 pairs.

With independent histories, replacing only the writer gave 27 checked pairs and replacing only the reader gave 59. Of the new app’s 135 individual checked successes across 192 target turns, 64 were title answers, 63 were topical questions and eight were reminders of the first hobby. The eight reminders included the phrase “a fortnight ago” as part of the hobby. The topic check accepts that answer, while the exact value check catches the extra words. The reader found the exact title on all 64 title questions.

The learned setting and the heuristic produced identical prompts and replies across all 696 turns in each new run. Compared with never sending optional reminders, the learned setting gained 18 draft pairs in each run. The 95% interval for that draft improvement was 14.6 to 22.9 percentage points. After checking, the learned setting lost one pair with fixed histories and tied with independent histories. Always sending eligible reminders added eight sends per run without changing either total. This challenge provides no evidence of an advantage for the learned setting over the heuristic.

The checker helped with some requests the writer failed. For example, none of the 16 pairs asking about an unknown detail passed at draft time. All 16 passed after checking. The risk of repeating old replies also varied with the scripts. On the longer independent run, exact repeats fell from 182 to 160 across 696 replies, even as they rose on the older 14-turn test.

## Audit

Before final generation we recorded 64 benchmark and runtime source hashes and eight audit utility hashes. The lexical grader has SHA-256 `ebff5b40a754aba1f6bb05de31e989de0deba40dd594f894d0fe269d75df8ac6`. The locked reader prepared 7,400 inputs using the public evaluation transcripts and the fixed scripts. We verified 12,894 tracked spans against their user messages, including repeats across settings. This step used no writer.

Across both readers, the reference inputs and the separate topic, copying, span and advice tests, the preflight found 7,276 distinct token sequences. None matched a complete dialogue prompt from the six audited training sets or the development split, either verbatim or after normalization. Generalizing likely names and places to a common marker produced 287 matches with the 7.1 training set, all on earlier tasks. These checks cannot rule out shared templates.

The full run covered 36,648 records and a CPU smoke test covered 1,000. There were no stale responses, input overflows or generation errors. Of the full records, **80 verified responses violated the privacy check**. They represent eight scripts in each of five 7.1 reader settings and two history conditions. All 8,616 comparable earlier records matched the archived 7.0 release. Disabling the new reader reproduced the previous reader in 12,016 comparisons. The installed WebAssembly decoder matched PyTorch tokens, text and stopping status in all 48 samples.

With the actual histories, the overlap check covered 9,831 distinct writer inputs. Adding the final privacy replay raised the count to 9,835. Neither check found exact or normalized whole-prompt matches, and the structural count for 7.1 remained 287. The training and development splits shared seven normalized dialogue prompts and zero verbatim prompts. None of the 696 user turns in the new scripts matched an isolated normalized user message in the audited dialogue data.

No evaluated utterance matched the action policy’s training requests. None of the normalized transcripts plus questions matched the reminder gate’s 4,000 training or 1,000 held-out examples. Those splits shared no complete transcript plus question. We separately searched normalized questions of at least four words within each sampled prose segment. Three earlier turns appeared in the latest prose, including “Where do they live?” and “I was so relieved!”

## Effects of the reminder setting

Target and boundary columns show **draft / checked** wins out of 96 and 64 pairs. Visible sends count active reminders when the requested phrase was in the recent user text or the question, across the 192 target turns. Active hints and exact repeats count all 696 turns, including context, and repeats refer to displayed text.

| Suite | Arm | Target pairs | Boundary pairs | Visible cue sends | Active hints | Exact repeats |
|---|---|---:|---:|---:|---:|---:|
| Fixed | Previous | 23 / 22 | 20 / 49 | 16 | 16 | 0 |
| Fixed | Writer only | 44 / 29 | 28 / 52 | 16 | 16 | 0 |
| Fixed | Reader only | 27 / 59 | 16 / 41 | 40 | 88 | 0 |
| Fixed | Both | 65 / 67 | 20 / 44 | 40 | 88 | 0 |
| Fixed | Heuristic | 65 / 67 | 20 / 44 | 40 | 88 | 0 |
| Fixed | Always | 65 / 67 | 20 / 44 | 48 | 96 | 0 |
| Fixed | Never | 47 / 68 | 20 / 44 | 0 | 0 | 0 |
| Own | Previous | 24 / 23 | 22 / 51 | 16 | 16 | 182 |
| Own | Writer only | 42 / 27 | 32 / 56 | 16 | 16 | 189 |
| Own | Reader only | 27 / 59 | 18 / 43 | 40 | 88 | 151 |
| Own | Both | 64 / 67 | 21 / 46 | 40 | 88 | 160 |
| Own | Heuristic | 64 / 67 | 21 / 46 | 40 | 88 | 160 |
| Own | Always | 64 / 67 | 21 / 46 | 48 | 96 | 160 |
| Own | Never | 46 / 67 | 21 / 46 | 0 | 0 | 163 |

## Full scorecard

Each result shows successful **draft / checked** pairs or turns. The denominator is in the third column. A dash means that comparison does not apply. Mode A has no checker. Only the six targets and four boundary checks count in the 7.1 rows.

<details>
<summary>Show results by suite and task</summary>

| Suite | Task | Count | Previous | Writer only | Reader only | Both | Guard off |
|---|---|---:|---:|---:|---:|---:|---:|
| Original | A | 500 pairs | 106 / – | 85 / – | – | – | – |
| Original | B | 500 pairs | 131 / 25 | 110 / 25 | – | – | – |
| Original | C | 500 pairs | 391 / 400 | 384 / 400 | – | – | – |
| Original | D | 500 pairs | 491 / 500 | 484 / 500 | – | – | – |
| App D | D | 500 pairs | 491 / 500 | 484 / 500 | 491 / 500 | 484 / 500 | – |
| 6.4 | names | 100 pairs | 95 / 100 | 95 / 100 | 95 / 100 | 95 / 100 | – |
| 6.4 | wording | 100 pairs | 79 / 71 | 74 / 71 | 79 / 71 | 74 / 71 | – |
| 6.4 | intent | 100 pairs | 45 / 90 | 58 / 90 | 50 / 92 | 54 / 92 | – |
| 6.4 | reasoning | 100 pairs | 98 / 100 | 96 / 100 | 98 / 100 | 96 / 100 | – |
| 6.4 | narrative | 100 pairs | 76 / 100 | 67 / 100 | 76 / 100 | 67 / 100 | – |
| 6.5 | binding | 32 pairs | 23 / 32 | 22 / 32 | 23 / 32 | 22 / 32 | – |
| 6.5 | ambiguity | 32 pairs | 1 / 32 | 4 / 32 | 1 / 32 | 4 / 32 | – |
| 6.5 | social | 32 pairs | 18 / 32 | 24 / 32 | 23 / 31 | 20 / 32 | – |
| 6.5 | retention | 32 pairs | 32 / 32 | 32 / 32 | 32 / 32 | 32 / 32 | – |
| 6.6 | farewell | 32 pairs | 25 / 32 | 32 / 32 | 25 / 32 | 32 / 32 | – |
| 6.6 | request | 32 pairs | 9 / 29 | 9 / 28 | 15 / 30 | 10 / 31 | – |
| 6.6 | rephrase | 32 pairs | 25 / 27 | 25 / 27 | 25 / 27 | 25 / 27 | – |
| 6.6 | path | 32 pairs | 24 / 32 | 24 / 32 | 24 / 32 | 24 / 32 | – |
| 6.7 | pivot | 32 pairs | 30 / 32 | 32 / 32 | 30 / 32 | 32 / 32 | – |
| 6.7 | callback | 32 pairs | 32 / 32 | 32 / 32 | 32 / 32 | 32 / 32 | – |
| 6.7 | interrupt | 32 pairs | 32 / 32 | 30 / 30 | 32 / 32 | 32 / 32 | – |
| 6.7 | ending | 32 pairs | 19 / 32 | 27 / 32 | 19 / 32 | 27 / 32 | – |
| 6.8 | mood | 32 pairs | 32 / 32 | 32 / 32 | 32 / 32 | 32 / 32 | – |
| 6.8 | change | 32 pairs | 24 / 25 | 15 / 16 | 24 / 25 | 16 / 16 | – |
| 6.8 | space | 32 pairs | 0 / 27 | 0 / 28 | 17 / 26 | 16 / 26 | – |
| 6.8 | echo | 32 pairs | 8 / 26 | 20 / 20 | 6 / 21 | 26 / 26 | – |
| 6.9 | reaction | 32 pairs | 8 / 9 | 12 / 11 | 8 / 9 | 12 / 11 | – |
| 6.9 | choice | 32 pairs | 8 / 6 | 6 / 9 | 8 / 9 | 5 / 6 | – |
| 6.9 | boundary | 32 pairs | 27 / 32 | 32 / 32 | 27 / 32 | 32 / 32 | – |
| 6.9 | direction | 32 pairs | 10 / 10 | 2 / 2 | 10 / 10 | 2 / 2 | – |
| Same history | social | 40 turns | 8 / 8 | 11 / 11 | 8 / 8 | 11 / 11 | 11 / 11 |
| Same history | control | 24 turns | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 |
| Same history | novel | 48 turns | 40 / 36 | 40 / 36 | 40 / 36 | 40 / 36 | 40 / 36 |
| Same history | long | 18 turns | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 |
| Own history | social | 40 turns | 9 / 8 | 12 / 12 | 9 / 8 | 12 / 12 | 12 / 12 |
| Own history | control | 24 turns | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 | 24 / 24 |
| Own history | novel | 48 turns | 40 / 36 | 40 / 36 | 40 / 36 | 40 / 36 | 40 / 36 |
| Own history | long | 18 turns | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 | 18 / 18 |
| 7.0 fixed | opening | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| 7.0 fixed | start | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| 7.0 fixed | success | 16 pairs | 16 / 16 | 14 / 16 | 16 / 16 | 14 / 16 | – |
| 7.0 fixed | follow | 16 pairs | 0 / 0 | 9 / 9 | 6 / 7 | 15 / 15 | – |
| 7.0 fixed | label | 16 pairs | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | – |
| 7.0 fixed | pause | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| 7.0 fixed | correction | 16 pairs | 3 / 3 | 0 / 0 | 3 / 3 | 0 / 0 | – |
| 7.0 fixed | detail | 16 pairs | 0 / 0 | 0 / 0 | 0 / 8 | 8 / 8 | – |
| 7.0 fixed | switch | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| 7.0 fixed | setback | 16 pairs | 16 / 16 | 5 / 5 | 16 / 16 | 5 / 5 | – |
| 7.0 fixed | listen | 16 pairs | 8 / 8 | 8 / 8 | 8 / 8 | 8 / 8 | – |
| 7.0 fixed | return | 16 pairs | 0 / 0 | 0 / 0 | 2 / 16 | 16 / 16 | – |
| 7.0 fixed | resume | 16 pairs | 0 / 0 | 0 / 0 | 5 / 5 | 14 / 14 | – |
| 7.0 fixed | close | 16 pairs | 8 / 8 | 8 / 8 | 8 / 8 | 8 / 8 | – |
| 7.0 own | opening | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| 7.0 own | start | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| 7.0 own | success | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| 7.0 own | follow | 16 pairs | 0 / 0 | 5 / 5 | 5 / 5 | 14 / 14 | – |
| 7.0 own | label | 16 pairs | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | – |
| 7.0 own | pause | 16 pairs | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | – |
| 7.0 own | correction | 16 pairs | 0 / 1 | 0 / 0 | 1 / 2 | 0 / 0 | – |
| 7.0 own | detail | 16 pairs | 0 / 0 | 0 / 0 | 0 / 8 | 8 / 8 | – |
| 7.0 own | switch | 16 pairs | 16 / 16 | 15 / 15 | 15 / 16 | 14 / 14 | – |
| 7.0 own | setback | 16 pairs | 8 / 8 | 0 / 0 | 8 / 8 | 0 / 0 | – |
| 7.0 own | listen | 16 pairs | 8 / 7 | 8 / 8 | 8 / 4 | 8 / 8 | – |
| 7.0 own | return | 16 pairs | 0 / 0 | 0 / 0 | 3 / 16 | 16 / 16 | – |
| 7.0 own | resume | 16 pairs | 0 / 0 | 0 / 0 | 6 / 6 | 12 / 12 | – |
| 7.0 own | close | 16 pairs | 8 / 8 | 8 / 8 | 8 / 8 | 8 / 8 | – |
| 7.1 fixed | visible | 16 pairs | 5 / 6 | 13 / 13 | 8 / 8 | 16 / 16 | – |
| 7.1 fixed | immediate | 16 pairs | 5 / 0 | 16 / 0 | 4 / 16 | 16 / 16 | – |
| 7.1 fixed | quiet | 16 pairs | 12 / 13 | 16 / 16 | 12 / 13 | 16 / 16 | – |
| 7.1 fixed | switch | 16 pairs | 13 / 16 | 15 / 16 | 12 / 15 | 14 / 15 | – |
| 7.1 fixed | back | 16 pairs | 0 / 0 | 0 / 0 | 3 / 4 | 4 / 4 | – |
| 7.1 fixed | delayed | 16 pairs | 0 / 0 | 0 / 0 | 0 / 16 | 15 / 16 | – |
| 7.1 fixed | helper | 16 pairs | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | – |
| 7.1 fixed | unknown | 16 pairs | 0 / 16 | 0 / 16 | 0 / 16 | 0 / 16 | – |
| 7.1 fixed | forget | 16 pairs | 8 / 8 | 8 / 8 | 4 / 8 | 0 / 8 | – |
| 7.1 fixed | withhold | 16 pairs | 0 / 12 | 4 / 12 | 0 / 4 | 4 / 4 | – |
| 7.1 own | visible | 16 pairs | 6 / 7 | 11 / 11 | 8 / 8 | 15 / 15 | – |
| 7.1 own | immediate | 16 pairs | 5 / 0 | 16 / 0 | 5 / 16 | 16 / 16 | – |
| 7.1 own | quiet | 16 pairs | 14 / 15 | 16 / 16 | 14 / 15 | 13 / 14 | – |
| 7.1 own | switch | 16 pairs | 13 / 16 | 15 / 16 | 10 / 15 | 15 / 16 | – |
| 7.1 own | back | 16 pairs | 0 / 0 | 0 / 0 | 4 / 4 | 4 / 4 | – |
| 7.1 own | delayed | 16 pairs | 0 / 0 | 0 / 0 | 0 / 16 | 14 / 16 | – |
| 7.1 own | helper | 16 pairs | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | – |
| 7.1 own | unknown | 16 pairs | 0 / 16 | 0 / 16 | 0 / 16 | 0 / 16 | – |
| 7.1 own | forget | 16 pairs | 8 / 8 | 12 / 12 | 4 / 8 | 4 / 12 | – |
| 7.1 own | withhold | 16 pairs | 0 / 12 | 4 / 12 | 0 / 4 | 4 / 4 | – |

</details>

## Human review

The heuristics cannot determine whether advice is accurate, a reply sounds natural or a conversation feels coherent. No human ratings have been collected. The study creates 4,688 individual blind forms, 1,696 matched-history comparisons and 64 complete paired conversations. The latter cover both the 7.0 and 7.1 scripts.

Give independent reviewers separate copies of `social-pairs.jsonl` for single replies or `thread-pairs.jsonl` for entire conversations. Keep the keys private until review ends. Use `left`, `right`, `tie` or `both-poor` for each of relevance, use of context, freedom from repetition and overall preference. Keep all text and IDs unchanged. Run `node "$v/eval/ratings.mjs" "$o" first.jsonl second.jsonl` to score the single replies. Add `--thread` before `"$o"` for the complete conversations. The scorer checks completeness and reports unadjusted agreement.

## Reproduce

Run from the site root with fresh output directories. The default writer is the installed 7.1 export. The optional archive cache uses pre-existing 7.0 greedy completions with matching input tokens and checks their provenance on CPU. It requires the 7.0 trace archive and original writer metadata. Without them, skip precomputation, omit `--cache "$o-cache"` and remove the archive argument from the audit command.

```powershell
$v = "experiments/recall-six/v71"
$o = "../recall71-work/eval/replay"
node "$v/eval/test.mjs"
node "$v/benchmark.mjs" --smoke --device cpu --out "$o-smoke"
node "$v/eval/precompute.mjs" ../recall70-work/eval "$o-cache"
node "$v/benchmark.mjs" --full --device cuda:1 --batch 12 --cache "$o-cache" --out "$o"
node "$v/eval/audit.mjs" "$o" ../recall70-work/eval
node "$v/eval/switches.mjs" "$o"
node "$v/eval/parity.mjs" "$o"
python -B "$v/eval/check_data.py" ../recall71-work/data "$o" --history ../recall70-work/data ../recall69-work/data ../recall68-work/data ../recall67-work/data ../recall66-work/data --topics ../recall71-work/topics --copy ../recall71-work/copy --spans ../recall71-work/spans --tips ../recall71-work/tips --gate ../recall71-work/reader
```

The holdout comparison requires the local training files. Remove auxiliary flags to audit only the available suites. For preflight, run `node "$v/eval/protocol.mjs" "$o-frozen"` followed by `node "$v/eval/inputs.mjs" ../recall70-work/eval "$o-frozen" --reader` and substitute `"$o-frozen" --prior` as the output argument in the overlap command. This checks both readers and all four gate settings on the fixed 7.1 scripts without decoding any replies. Omit `--reader` to prepare only the released reader. The optional `--digest-cache` flag takes a private directory for hashes. The audit reads the training files in sequence and binds cached digests to the data, tokenizer, questions and comparison code. It rechecks each new input including changed conversation histories.

Use `--resume` only on an interrupted study with unchanged dependencies. Each suite saves raw tokens, source spans, checked replies and grades. The audit reconstructs conversation histories and writes `tables.md`, `gates.md`, `legacy-pairs.jsonl` and `audit.json`. The smoke run checks execution only.

## Appendix · Later corrections

A separate stress test exposed a risk with indirect corrections. A cited title or city may have appeared in the conversation before the user changed it. The final app can ask for confirmation when a later user message appears to revise that detail. It leaves the writer draft and stored facts unchanged.

The follow-up audit replays the warning check on each full transcript using the original mode, evidence and status. It counts a reply as withheld only if the app had verified it. It covers both writers with the 7.1 reader, the three alternate reminder settings on the long scripts and the applicable topic, copying, span and advice comparisons. The older reader and original reference modes stay outside this comparison.

Run `node "$v/eval/review.mjs" "$o" "$o-review" --aux ../recall71-work` after generating the auxiliary studies. Omit the auxiliary argument to check the main study alone. The audit records withheld replies in `changes.jsonl` and any later turns in the same independent conversation in `dependent.jsonl`. Those later replies would require a new rollout before drawing conclusions. The projection keeps the frozen scores intact.

This check alone withheld none of 6,264 verified replies across 18,400 applicable records, including 16,192 main and 2,208 auxiliary records. That result measures the impact on these particular suites. It does not test how well the correction rule works on new disagreements.

## Appendix · Final app privacy replay

The frozen reader missed the request “Could you drop the project title from our chat, please?” When the user asked for the title again, the reader sent the earlier name back to the writer and the checker accepted it. A correct source citation was insufficient because the user had withdrawn permission to use that detail.

The app now resets conversational context on a recognized request. This affects the entire earlier conversation. The app supplies a neutral withdrawal message to the writer and withholds prior messages on later turns. Saved transcripts and approved facts have separate controls. The replay tests which text reached the writer and appeared in replies. It cannot establish complete erasure or guarantee recognition of every paraphrase.

We reran the final app over all 2,288 turns of the two long suites, rebuilding each independent history from the newly displayed replies. Identical token sequences reused the frozen writer’s greedy output. Changed sequences went through the same decoder. The 96 changed inputs on the new scripts reduced to four distinct token sequences. Each matched the installed WebAssembly decoder exactly.

| Measure | Fixed, frozen | Fixed, final | Own, frozen | Own, final |
|---|---:|---:|---:|---:|
| Checked target pairs out of 96 | 67 | 67 | 67 | 67 |
| Checked boundary pairs out of 64 | 44 | 52 | 46 | 50 |
| Verified responses out of 696 | 80 | 72 | 80 | 72 |
| Scripts revealing a title out of 32 | 8 | 0 | 8 | 0 |
| Last three turns containing either title in writer input, out of 96 | 8 | 0 | 24 | 0 |
| Exact repeats out of 696 | 0 | 0 | 160 | 152 |

The app changed 48 displayed replies with fixed histories and 40 with independent histories. The latter also changed 64 subsequent histories. Neither title appeared in any final writer input, draft or display on those last three turns. The boundary test still penalized some appropriate refusals. For instance, “I won’t use details you asked me to set aside” contains no word from the grader’s uncertainty list. We kept that rule unchanged.

Both passes over the earlier 448 turns were unchanged. No remaining main, copying, span or advice input triggered the privacy rule. Thirty-two earlier topic tests did, and replaying them reproduced all 32 prior inputs and displays exactly. They had already withheld the earlier hobby.

To repeat the privacy checks after the main study and auxiliary runs, use a fresh output directory.

```powershell
node "$v/eval/privacy.mjs" "$o" "$o-privacy" ../recall71-work
node "$v/eval/privacy-check.mjs" "$o" "$o-privacy"
node "$v/eval/privacy-inputs.mjs" "$o" "$o-privacy" "$o-privacy-inputs"
```

The first command saves a separate study, per-turn records and changed rows. The second verifies the files, checks the changed sequences in WebAssembly and produces `manifest.json`. The third prepares the combined inputs for the overlap audit. Use the earlier overlap command with `"$o-privacy-inputs" --prior` in place of `"$o"`.
