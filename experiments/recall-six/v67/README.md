# Recall 6.7 · Following a change of mind

[Open the local app](http://127.0.0.1:4208/softn/#recall-six-seven) · [Player guide](PLAYER.md) · [Conversation and reasoning](BENCHMARK.md) · [Graph study](EVIDENCE.md) · [Quantization](QUANTIZATION.md) · [Reproduction](REPRODUCE.md)

**Recall follows explicit changes of direction more reliably. Free conversation is still uneven.** The trained writer improved from 42 to 94 of 128 paired conversation tests before display corrections. On a different set of 40 social turns using the app's own preceding replies, the automated score fell from 15 to 9. Repetition and generic replies are the most visible problems. A higher score on the first test does not establish that the new writer sounds more natural overall.

## Try it

* Start with the editable topic-switch conversation. Ask the writer to listen, change the subject, then ask for one question. Inspect the original draft alongside any final correction.
* Tell it “I live in Adelaide.” Then say “Actually, I live in Wellington.” Ask where you live. In the browser run the writer acknowledged the change and answered “You live in Wellington.” A fact only persists across chats if you review and approve it.
* Try the long friendship chain. Compare the same writer with and without a shortened hint. The Invercargill example exposes a real failure. The writer missed even with the hint, while the evidence checker could still supply the answer. Inspect all four supporting statements. See the player guide for a second example.

Open `Recall-6.7.html` in the local delivery folder to browse the entire new conversation study offline. Choose **Writer draft** to see the neural output or **Displayed reply** to include the reader and the later display correction. Filter by skill, gains and regressions. Each case includes the original messages.

## 1. Training for dialogue

We retained the 249,073,920-parameter writer and the 15,171-parameter semantic reader. The writer uses the project's own 6.6 model. No external pretrained model was introduced. A separate reader supplies conversational cues or verified facts, and a checker can correct or withhold answers. Memory writes update the local workspace independently of the writer.

[The curriculum](conversation.py) has **80,938 examples**. Of those, 65,350 include at least one prior exchange. Training covered 6,735,355 context and target tokens, of which 1,692,627 were prediction targets. The mix includes 12,238 eligible multi-turn rows from the local `hf_conv_mega.jsonl` file, 29,200 newly generated lessons, and 39,500 examples sampled from the previous curriculum for retention. The latter include earlier dialogue, reasoning and prose. The multi-turn count includes generated conversations. The new lessons contrast pauses with invitations to ask, current topics with earlier ones, plain corrections with sign-offs and compact evidence with distracting history.

The additional local rows came from the training split of three labelled families. The builder retained 6,023 Blended Skill Talk, 5,484 Empathetic and 731 SmolTalk Everyday examples. It screened length and content, removed duplicate requests within the local selection and excluded reserved material before encoding. The app and source archive contain no source chat files or tokenized training rows. Filtering cannot establish complete privacy or grant redistribution rights. The app remains a local research preview.

The final 6.6 latent weights were unavailable. Replaying the last 190 updates yielded a different digest. We therefore reconstructed a compatible latent state using the packed file and the earlier step 2,400 checkpoint. Re-exporting this state reproduced all 62,546,944 bytes of the 6.6 writer. [Recovery details](recover.py) describe how the quantization bins are restored. The fit used a fresh optimizer, learned scales and hard ternary projections throughout. The final update was fixed before evaluation. We trained for 766 AdamW updates with seed 67013, peak writer rate 0.000007, peak scale rate 0.00055 and the original retention objective on earlier reasoning examples.

### What changed in conversation?

All 128 pairs and the scoring rules were frozen before fitting. Both sides must pass. Each row contains 32 pairs. The first two columns show the uncorrected neural drafts. The final columns include the rest of the app.

| New test | 6.6 draft | 6.7 draft | 6.6 shown | 6.7 shown before fix | 6.7 shown after fix |
|---|---:|---:|---:|---:|---:|
| Change subject | 25 | 32 | 32 | 32 | 32 |
| Return to an earlier topic | 0 | 9 | 16 | 16 | 16 |
| Interrupt or invite a question | 17 | 30 | 16 | 16 | 30 |
| Acknowledge a fact or end the chat | 0 | 23 | 31 | 23 | 32 |
| **Total out of 128** | **42** | **94** | **95** | **87** | **110** |

The original displayed total fell even while drafts improved. The reader treated “no tips” as a request for silence, including when a question was explicitly invited. The writer also sometimes acknowledged a fact while ignoring a goodbye. The [post-study display rule](display.mjs) keeps a single requested question if it offers no advice and adds a labelled sign-off when the writer misses a departure after a supported statement. Replaying 3,208 app turns changed 23 displayed answers, all on this test. The writer weights and all drafts stayed fixed. The final column is a follow-up on observed failures. It needs independent testing on fresh wording.

The original 500 factual pairs went from 482 to 483 correct drafts, a paired change of +0.2 percentage points with a 95% interval of −0.4 to +1.0. Both systems answered all 500 after checking. The earlier question-versus-advice test rose from 13 to 28 of 32 draft pairs. The separate 40-turn social test dropped to 9 with its own chat histories and 6 with identical histories. Human ratings of the 1,376 blind items are still pending. The [full benchmark](BENCHMARK.md) includes failure cases and overlap checks.

### Reference language scores

Lower perplexity means the model assigned more probability to the reference text. Numbers within a row share the same tokenizer and targets.

| Evaluation | 6.6 | 6.7 |
|---|---:|---:|
| Original held chat, 102 | 23.322 | 23.119 |
| Earlier chat, 384 | 4.950 | 4.942 |
| Additional chat, 512 | 5.563 | 5.577 |
| Cosmopedia, 512 | 25.189 | 25.215 |
| FineWeb-Edu, 512 | 34.463 | 34.446 |

The original chat change was −0.87% with a paired 95% interval of −2.10% to +0.32%. The additional chat set worsened by 0.26% [+0.06%, +0.46%]. A check across both curricula retained all original 102 cases and 344 of the additional 512 after excluding normalized request matches, complete target matches and any shared span of 13 target tokens. On those 344, perplexity moved from 6.194 to 6.201. The evidence for broad language improvement is weak.

## 2. Shorter evidence

When a complete current friendship path exceeds the writer's evidence allowance, the reader checks the entire path and offers the last supported city statement if it fits. The complete proof stays visible and the retained chat is preserved. The writer can use the supplied endpoint directly. This measures use of retrieved evidence. It cannot establish independent graph discovery.

On 64 new long-path pairs the 6.7 writer went from **5 without the short hint to 48 with it**. The 6.6 writer with the new reader reached 23. On the original 32 pairs the new writer improved from 17 to 21 when the short hint was enabled. All 64 unsupported pairs were withheld or clarified by the checker. The raw writer sometimes produced the vague phrase “I don’t know why.” [Graph results](EVIDENCE.md) cover 2,048 records, including true negatives and source checks.

## 3. Learning scales and gradually applying quantization

The [four-condition experiment](QUANTIZATION.md) isolates the two training changes using the original 6.6 corpus. Learned scales had an average advantage of 7.3 percentage points on the factual pair test. Gradual quantization had an average effect of −0.7 points. Learned scales without a ramp scored 484 of 500, compared with 482 for both interventions. These estimates describe one training seed. The 484 score belongs to the separate experiment.

## Priorities for another round

1. Reduce repeated acknowledgements while maintaining the ability to ask an appropriate follow-up. Evaluate with blind ratings and unused topics.
2. Give the reader a grounded way to refer back to the first or most recent topic. The current checker withheld correct writer answers to direct earlier-topic questions.
3. Improve exact copying of names and places from evidence, including accents, and request the specific missing link when the graph is incomplete.
