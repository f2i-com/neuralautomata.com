# Recall 6.8 · Can a small writer pick up an earlier thread?

[Try the local SoftN demo](http://127.0.0.1:4209/softn/#recall-six-eight) · [Walkthrough](PLAYER.md) · [Benchmark](BENCHMARK.md) · [Topic memory](TOPICS.md) · [Copying](COPY.md) · [Reproduction](REPRODUCE.md)

**The clearest improvement is remembering what the user was talking about.** The writer is better at copying unfamiliar names too, although it still needs a checker. Conversation is a mixed result. It recognises more changes in mood but uses fewer different replies.

## Try it

In D Combined choose **Revisit a hobby**. Mention sailing and pottery, then add the short story. Ask “What was the first hobby I mentioned?” Compare lookup on and off. The same writer chose sailing with the reader and pottery without it. Ask for a follow-up about that first hobby and inspect both drafts. On that turn the unassisted writer actually asked the better question.

**Which Mira?** shows how the app handles uncertainty. When two people share a first name, it asks which person you mean. When the person is clear but a city is missing, it asks for that city. Inspect the source text before relying on an answer.

## What was measured

Each score below counts a pair only when the reply passes in both conversations. A draft is generated text and can already contain information supplied by the reader. A display is what the app shows after its checks. The benchmarks use fixed, automated criteria. Human ratings are pending.

| Test | 6.7 drafts | 6.8 drafts | 6.8 displays |
|---|---:|---:|---:|
| Main factual test, Combined | 483/500 | 487/500 | 500/500 |
| Return to an earlier subject, older wording | 9/32 | 32/32 | 32/32 |
| New supported topic questions | 16/96 | 77/96 | 96/96 |
| New topic questions with inadequate support | 0/64 | 0/64 | 64/64 |
| Accented names and places | 3/32 | 14/32 | 32/32 |
| Exact questions for missing links | 0/64 | 48/64 | 64/64 |
| Four conversation contrasts | 33/128 | 95/128 | 123/128 |

In the main test 6.7 also displayed 500/500 correct pairs. Modes A and B each lost six draft pairs and C gained three. The main comparison used 22,296 records including controls. Topic and copying studies were separate. The offline viewer shows both sides of 416 new pairs and lets you filter for regressions. It does not contain the entire benchmark.

* **Conversation.** The 6.8 writer did better at acknowledging a setback or good news and at honouring requests to pause. It missed every paired test requiring a concrete suggestion versus listening. On the 256 turns in this challenge, 6.8 produced 53 distinct displays against 67 previously. “I’m here with you.” appeared 64 times. In independent chats the number of displays passing the topic and freshness check increased from 9 to 12 out of 40.
* **Memory.** The reader looks back through up to 64 user turns for a supported topic, activity or preference. It passes a short clue to the writer and can show the original words. Swapping only the writer raised performance from 16 to 20 of 96 supported pairs. Swapping only the reader raised it to 47. Both together reached 77. No topic becomes a permanent fact automatically. The model needed help to abstain on unsupported questions and to phrase follow-ups as questions.
* **Copying.** Explicit training improved spelling even with the older reader. For missing facts, the combination of a precise clue and new training helped. The checker can still supply the entire final question. More than half of the accented pairs failed before checking.

After freezing the study we corrected stale preferences after a withdrawal, premature goodbyes and direct missing-city hints where the user had already mentioned the person. We kept the original scores and replayed 3,464 app records separately. The 42 changes were all in an older wording test, taking its draft result from 74 to 86 of 100 pairs. The 71 checked pairs were unchanged. All 768 topic and 256 copying replays agreed with the frozen records. These targeted fixes still need a fresh independent challenge.

## What was trained

This continues the project's own 249,073,920-parameter writer. We recovered the exact packed 6.7 weights from the prior export and an earlier training checkpoint. The positions of weights inside each quantisation interval are estimates. The old optimiser state was not resumed. A new single-seed run trained for all 985 planned steps, using 104,850 examples, 87,662 with multiple turns, and 8,430,013 tokens, including 1,728,573 supervised tokens. We retained the last full-precision training weights locally for future work.

There were 57,750 newly generated lessons and 47,100 examples sampled from the earlier training mixture, including 14,750 filtered local dialogue examples and 3,850 prose examples. This round used existing data and project-generated material. The final model was selected by the planned step count. The separately downloadable SoftN file contains the model, tokenizer, reader, ZIPP runtime components and decoder. It is 56,647,299 bytes. The packed writer is 62,546,944 bytes before archive compression.

## Cost to language prediction

Lower perplexity means better next-token prediction. All five held sets worsened slightly. The 102-chat estimate rose 0.94% with a paired bootstrap interval of +0.03% to +1.87%. One other original row exceeded a length or special-token constraint. These intervals describe sampling of cases, with no measurement of variation between training seeds.

| Held set | 6.7 | 6.8 | After removing overlaps, 6.7 → 6.8 |
|---|---:|---:|---:|
| Original chat | 23.119 | 23.336 | 23.119 → 23.336 (102) |
| Prior dialogue | 4.942 | 4.992 | 5.578 → 5.636 (300) |
| Additional conversation | 5.577 | 5.622 | 6.201 → 6.253 (344) |
| Cosmopedia | 25.215 | 25.359 | 25.600 → 25.748 (488) |
| FineWeb | 34.446 | 34.743 | 34.510 → 34.801 (505) |

The final column excludes matching targets and shared 13-token passages found across the three recent training sets. Parentheses give remaining counts. Filtering changes difficulty, so compare versions within each column. No complete normalised benchmark prompts matched those training sets, but related wording and templates remain. See the separate language sensitivity and prompt audits in the evidence archive.

## Next experiment

Test whether training the writer to mention one specific detail from the current turn and to select an appropriate action can improve the conversation without sacrificing language prediction. Contrast a question, a short acknowledgement and one practical suggestion for the same underlying story. Penalise repeated openings and invented details in the evaluation. Use blind human comparisons before calling any change more natural. Separately, test copying a verified span directly so that spelling stops depending on free generation.

This is a local research build. The training corpora and checkpoints are excluded from the delivery. Rights to redistribute the learned model and its source mixture have not been established for a public release.
