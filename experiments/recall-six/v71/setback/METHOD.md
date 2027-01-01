# Does a sadness cue stop a repeated question?

**No in these chats.** Recall 7.1 replied “What have you tried so far?” to all 32 setbacks after its own earlier replies. Turning the writer’s [sad] cue on or off changed none of them. Every chat had already used that exact question when the user named their project five turns earlier.

This is an exploratory replay. We chose the turn after seeing its poor performance in the [main benchmark](../BENCHMARK.md). No model, reader, checker or benchmark score was changed.

## Paired intervention

The test covers turn 10 in each of 32 fourteen-turn scripts, replayed twice. In one setting, the preceding nine replies were the model’s actual displays. In the other, they were fixed replies from the original scripts. These are the same user messages with two histories, not 64 independent conversations.

For every saved app turn, we ran the 7.1 reader again. We checked the retained history and original input token IDs against the archived turn. Then we sent two versions of the prompt to the same packed writer. One had the original user message alone and one added a single [sad] line immediately before it. Both retained exactly the same user and assistant text as the original writer input. No turn was trimmed by the intervention. The longest prompt used 117 of 160 tokens.

The original action remained “acknowledge.” Both drafts went through the same unmodified checker. Across all 64 original turns, input IDs, generated tokens, text, display, origin and scores matched the saved records. All 128 drafts decoded successfully. The checker left every draft unchanged, so the table applies to drafts and displays alike.

| Earlier replies | Writer cue | Passes | Question-free acknowledgements | Questions | Repeated earlier reply | Distinct replies |
|---|---|---:|---:|---:|---:|---:|
| Model’s own | Original | 0 | 0 | 32 | 32 | 1 |
| Model’s own | Always off | 0 | 0 | 32 | 32 | 1 |
| Model’s own | Always on | 0 | 0 | 32 | 32 | 1 |
| Fixed | Original | 12 | 1 | 31 | 0 | 5 |
| Fixed | Always off | 12 | 12 | 20 | 0 | 2 |
| Fixed | Always on | 12 | 1 | 31 | 0 | 5 |

Each row covers 32 messages. The [original scorer](../../v70/eval/score.mjs) checks for a setback expression, no positive or farewell cue and no exact earlier reply after text normalization. A question is allowed. The extra question-free count requires a pass with no question mark. The literal and normalized repetition counts agree in this test.

## How to interpret the difference

Only **5 of 32** repeated replies also appeared among the three exchanges retained in the writer’s own-history prompt. For the other 27, the matching earlier reply was outside that window. The repeated question could be a high-probability fallback. This test cannot establish that the model copied it from earlier text.

With fixed replies, turning the cue on changed 14 outputs. Three gained a pass and three lost one. In script thread70-001, side 0, “What have you tried so far?” became “That sounds frustrating. What went wrong with the project?” In the same script on side 1, “That sounds frustrating.” became “That sounds frustrating. What happened?” In thread70-005, side 0, the same short acknowledgement became “What have you tried so far?” A surface pass does not establish that the model understood the cause of the setback.

There were only two user phrasings. The original reader always supplied the cue for “Honestly it went pretty badly. I’m feeling flat.” and always omitted it for “I had a miserable time with it. Really disappointing.” The 12 passes with fixed replies were all on the first wording under every cue setting. Consequently the original tagged and untagged groups cannot tell us the effect of the cue. The paired intervention holds the message constant. We did not generate later turns or test what happens when users respond to the changed replies.

A useful next experiment would train on varied setbacks following the model’s own earlier replies, then compare unseen phrasings in matched conversations with and without a repeated earlier question. Score full-transcript repetition separately from repetition visible to the writer. Include situations where the user asks to be heard and situations where they invite a question.

## Reproduce

From experiments/recall-six, use a root with the completed 7.1 benchmark in eval/release and no previous setback directory.

~~~powershell
node v71/setback/replay.mjs ../../../recall71-work cuda:0
~~~

The script writes a separate setback directory. The study.json manifest records the model, original outputs, scorer and input hashes. The inputs.jsonl and results.jsonl files retain the paired inputs, outputs and earlier matching turn numbers (zero-based). The scores.json file includes reply frequencies, gains, losses and results split by original cue. The writer uses greedy decoding in batches of 16. No training data is needed.
