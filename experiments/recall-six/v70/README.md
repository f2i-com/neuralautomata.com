# Recall 7.0 · Can it stay on topic?

[Try 7.0](http://127.0.0.1:4211/softn/#recall-seven) · [Compare 6.9](http://127.0.0.1:4211/softn/#recall-six-nine) · [Player guide](PLAYER.md) · [Training](TRAINING.md) · [Benchmarks](BENCHMARK.md) · [Advice study](tips/METHOD.md) · [Memory checks](AUXILIARY.md) · [Reproduction](REPRODUCE.md)

**Recall 7.0 repeats itself less, but it loses the topic more often than 6.9.** The writer improved on all five language prediction tests after another 250 million training tokens. When the app had to live with its own earlier replies, fewer turns passed the conversation checks. Keep 6.9 available as a comparison. Both versions are experimental.

## Try it in five minutes

1. In **D Combined**, select **Back to the bread**. Send each message in order. Watch what happens when you ask for advice about sticky dough, talk about a walk, then go back to the bread.
2. Choose **Compare earlier detail on and off**. Read the earlier line that the reader selected. Then check whether the suggestion actually addresses the problem. The comparison uses the same chat without saving either alternative.
3. Select **Blurry photos** in a fresh chat. Inspect the writer’s original text and the response displayed after checking. The checker can stop a repeated phrase without solving the underlying problem.
4. Try **Where is Élodie?** for a contrast. Here the app has explicit evidence it can check. It should hold back a missing city, then preserve the spelling of Gdańsk once supplied.

For an independent comparison, start with `Review.html` in the delivery before opening the labelled viewers. It lets you rate 32 complete conversations, 96 suggestions and 1,000 shorter pairs. `Recall-7.0.html` then shows full transcripts, exact prompts, earlier messages and grading. `Recall-7.0-pairs.html` covers 704 pairs from six earlier studies. `Training-7.0.html` tracks the nine checkpoints.

## 1. Sustained conversation

Thirty-two fourteen-turn scripts start with a new hobby. The user shares news, renames a project, pauses questions, switches topics and returns. Two scripts form a pair with different hobbies and project names. A strict pass needs both halves right. The five checks most dependent on topical detail cover the first follow-up, corrected name, topic switch, return and resumption. A successful switch alone earns only one of those five points.

| Check | 6.9 | 7.0 writer only | 7.0 reader only | Both |
|---|---:|---:|---:|---:|
| Displayed turns passing with each app's own history, out of 448 | 239 | 230 | 237 | 218 |
| Displayed turns passing with identical histories, out of 448 | 238 | 251 | 236 | 237 |
| Topic and detail pairs with own history, out of 80 | 23 | 21 | 23 | 16 |
| First follow-up pairs with own history, out of 16 | 7 | 5 | 7 | 0 |
| Greeting pairs with own history, out of 16 | 8 | 16 | 8 | 16 |

Exact repeats fell from **23 to 4** in the 448 replies. Near repeats fell from 44 to 18. The number of distinct replies stayed at 145. In both history conditions the full app lost 7 of 80 strict topic and detail pairs. For own histories the paired difference was −8.75 percentage points, with a 95% interval of −13.75 to −3.75 across the 16 paired scenarios. All 16 passes came from explicit switches. Neither version passed a pair on the corrected project name or either later return to the original hobby.

Three failure modes call for different fixes.

- **Selecting the wrong reminder.** The reader chose a sentence about success instead of the hobby in all 32 early follow-ups. The hobby was still visible, but the number of replies mentioning the right subject fell from 18 to 5.
- **Ignoring visible information.** The new project name was visible in all 32 requests. None of the final replies supplied it.
- **Running out of context.** In all 32 return requests and all 32 resumption requests, the original hobby had dropped out of the writer's input.

The reader can search up to 64 earlier user messages for a short description. The writer sees up to 12 recent exchanges within 160 input tokens, including the current question and any cues. A reminder is temporary. Approved facts live in separate memory. Neither changes the model’s weights during a chat.

### When less context helped

After inspecting the misses, we replayed the first 32 follow-ups with the same writer, action, previous messages and checker. Only the reminder line changed.

| Earlier detail supplied | Drafts passing, out of 32 | Displays passing, out of 32 | Both displays passing, out of 16 |
|---|---:|---:|---:|
| Original sentence about success | 4 | 5 | 0 |
| No extra reminder | 16 | 17 | 5 |
| First sentence introducing the subject | 15 | 16 | 3 |

The hobby was already visible. Repeating a less relevant sentence appears to have distracted the writer. Both alternatives helped on these examples. This is exploratory, with just two follow-up phrasings and no later turns regenerated. It did not change the demo. A useful next trial would train a reader to withhold the reminder when recent messages already identify the subject, then test complete conversations on new scripts. For corrections, measure whether the writer can use a visible name before increasing the context window.

## 2. Giving a specific suggestion

The [advice experiment](tips/METHOD.md) changes the difficulty while keeping the hobby and request the same. Twenty-four paired activities are tested immediately and after 13 unrelated turns. The long version places the relevant problem outside the writer’s recent history. The new reader recovered the intended statement in **94 of 96** cases.

| Display check | 6.9 | 7.0 as measured | Final 7.0 app |
|---|---:|---:|---:|
| Problem wording and action, out of 96 | 2 | 19 | 16 |
| Also mentions a technique, out of 96 | 0 | 2 | 2 |
| Different replies for different problems, out of 48 pairs | 4 | 37 | 30 |
| Both targeted and different, out of 48 pairs | 0 | 0 | 0 |

With the same new reader and writer, removing only the earlier-detail line reduced the original 19 wording hits to 4. The extra information changes what the model says. Usefulness is another question. Even “You could mark the row ends upwards” counted as a technique for extra stitches. The two technique matches do not establish two useful answers. The original blind packet and the results under `tips/release` preserve the first evaluation.

**What changed after testing.** A shared word like “practise” allowed a draft about a slow serve to override a correction for kayaking. The final display keeps the ordinary instruction check and screens context-based advice for repeated three-word phrases. Drafts remain visible. Restoring the ordinary check changed seven answers in the main comparison and nine in the advice study. The extra repetition check never had to intervene in these suites. An earlier request task recovered from 22 to 29 checked pairs out of 32, compared with 31 in 6.9. All seven improved replies used variations of the same generic suggestion. Neither set of fourteen-turn transcripts changed. The revised numbers are a replay on the same examples and need fresh validation.

In the guided bread chat, the writer says “For a start, make a small batch first.” After the walk it suggests “You could try a shorter steep.” It can find the sentence about dough and still give poor advice. The final photography reply avoids the repetitive draft but suggests changing camera height, which misses the problem of low light.

## 3. Learning from a larger text mixture

The project’s own 249M-parameter ternary writer continued from 6.9 for exactly **250,000,000 non-padding tokens**. These include 196,513,084 prediction targets. The pass included 130,000 new sustained-conversation exercises, filtered local chat, memory practice, Cosmopedia and FineWeb. About 32.85M tokens were in complete examples seen in 6.5–6.9. Some chat sources are distilled.

On the original 102 chat examples, perplexity fell from **22.277 to 20.338**. On the additional 512 conversations it fell from 5.480 to 5.357. Lower values mean better prediction of the reference wording. The gains persisted when filtering overlaps. The [training report](TRAINING.md) gives the complete breakdown and the effects of the final dialogue phase.

## Facts, memory and reliability

In the original 500 Combined fact pairs, 487 drafts passed in 6.9 and 491 passed in 7.0. All four gains involve the same place-name distinction. Checked answers remained at 500/500. The standalone Transformer and Memory modes each lost 30 draft pairs, while Graph gained three. On the separate [480 memory and copying pairs](AUXILIARY.md), both checked apps passed all pairs, but the new writer alone passed only 14 of 80 exact Unicode pairs and none of 64 unsupported-topic pairs. Evidence checks and copying still do important work.

The main study produced 26,904 records across all conditions with zero generation errors, context overflows, stale results or incorrect verifications under the automated rules. The overlap audit found no exact or normalised full-prompt matches among 7,046 distinct inputs in the comparison with recent dialogue files. One short, older question appeared in prose.

The ZIPP WebAssembly decoder matched all 256 greedy choices in a separate CPU check of 1,048,576 logits. All 34 sampled generations from the main study, 25 from the memory studies and eight from the advice study matched the reference decoder. Replaying the final checker left 4,616 main-study drafts and 1,056 memory and advice drafts unchanged. These are technical checks. Scripted questions, lexical scoring and the small number of scenarios limit conclusions about natural conversation. No human preference scores were collected.

This local demo is an experimental build. It can invent facts and produce irrelevant advice. Use fictional examples. The private training data, full-precision states and optimiser checkpoints are excluded from the delivery. Public redistribution rights for the data mixture and weights have not been established.
