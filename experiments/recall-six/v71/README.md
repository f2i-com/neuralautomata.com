# Recall 7.1 · What survives a detour?

[Open the SoftN app](https://neuralautomata.com/softn/#recall-seven-one) · [Try the previous version](https://neuralautomata.com/softn/#recall-seven) · [Player guide](PLAYER.md)

**The clearest gain was remembering a renamed project.** Tell Recall a project is called Lantern, rename it Aurora, change the subject, then ask what you called it. In the 32 new scripted chats Recall 7.1 returned the latest title every time, both immediately and after a detour. In the same chats it missed every question about who had taken over as helper. Its memory is selective and its language can still sound repetitive.

For a first try, stay in **D Combined** and choose **Rename a project**. Edit any line. Select **Inspect** under a reply to see the writer’s draft, the checked response and the exact message supplying a detail. Compare readers to see what the same model does with different evidence. Use fictional details.

## What changed

- **More conversation practice.** We continued the project’s 249M-parameter ternary writer for 400M non-padding tokens, 60% above the previous run. This includes 37,800 synthetic conversations of 10 to 30 turns, more local chat and reading examples, earlier practice and filtered prose. The raw text stayed local. About 39.35M tokens belonged to examples that matched earlier training rows exactly.
- **Following a subject.** Modes C and D reconstruct a temporary record of subjects, project names and changes from up to 64 earlier exchanges. With explicit saving, reopening a chat restores its usable history. The writer alone sees just 160 input tokens. Approved facts remain separate.
- **Choosing reminders.** A small learned gate decides whether to include an eligible user phrase. A separate checker can repair or decline drafts. In the new long chats, turning reminders off reduced correct draft pairs from 64 to 46 out of 96, while checked scores stayed at 67. A hand-written reminder rule tied the trained gate. This study does not establish an advantage over that rule.

## What worked and what regressed

| Measure | Recall 7.0 | Recall 7.1 |
|---|---:|---:|
| Detail checks in 18–26-turn chats, displayed replies | 52 / 192 | 135 / 192 |
| Same checks, requiring both versions of each scenario to pass | 23 / 96 | 67 / 96 |
| Earlier 14-turn chats, paired targets after checking | 16 / 80 | 64 / 80 |
| Factual pairs before checking | 491 / 500 | 484 / 500 |
| Factual pairs after checking | 500 / 500 | 500 / 500 |
| Advice with wording specific to the difficulty | 16 / 96 | 29 / 96 |
| Advice mentioning a possible technique | 2 / 96 | 4 / 96 |
| Exact repeats across the earlier 14-turn chats, lower is better | 4 / 448 | 62 / 448 |

The conversation rows use each app’s own earlier replies. The 192 displayed answers include 31 of 32 immediate hobby questions, 32 of 32 switches, 32 of 32 immediate titles, 32 of 32 delayed titles, 8 of 32 returns to the first activity and 0 of 32 replacement helpers. No conversation passed every target. Under the 7.0 writer with the new reader, the paired result rose from 23 to 59. Changing only the writer reached 27. Most of the gain came from the reader.

More text improved prediction on FineWeb and Cosmopedia by 3.23% and 2.69% in perplexity. Everyday dialogue perplexity got 1.27% worse. This single continuation changed both the quantity and mix of data. The automated checks measure particular words and behaviours. There are no human preference ratings.

## Two issues caught in testing

**An older message can be true and still be out of date.** In a separate informal wording test, 7.1 initially verified six outdated answers. We added a check for later indications of a change, including some misspellings. Replaying the 36 cases in the final app replaced those six answers with clarification requests. They still count as misses. The checked score was 18 of 36, up from 13 for 7.0.

**A request to drop a title was missed.** Eight of 32 new chats used wording that the original reader failed to recognise. The main study retains those results. The final app filters earlier messages before preparing the writer input when it recognises a withdrawal. We reran 2,288 turns including both history settings. No withdrawn titles appeared in the 192 relevant prompts, drafts or displayed responses. These tests informed the fix, so they do not establish that all phrasings work. An unverified draft can still invent a name.

A request to set a detail aside conservatively blocks **all earlier chat context**. It does not erase visible messages, an earlier saved copy, exported files or approved memories. Delete or replace saved copies and remove approved facts with their separate controls. No conversation can retrain the installed model.

## Inspect the run

Open the following files together from the local delivery folder.

| File | Contents |
|---|---|
| `Recall-7.1.html` | All 32 long chats. Switch between each model’s own conversation and a common history, or compare the final app with the original study. |
| `Recall-7.1-pairs.html` | 704 shorter paired tests with drafts, displayed answers and outcome filters. |
| `Training-7.1.html` | Nine checkpoints, development scores and token counts. |
| `Review.html` | An offline blind rating form for the original comparisons. Keep the evidence keys separate. |
| `recall-seven-one.softn` | The portable app, weights, tokenizer and local ZIPP decoder. No inference service is required. |

The source overlay, rollback ZIP, evidence, blind review materials and SHA-256 manifest are separate files. This is an experimental release. Training checkpoints, raw data and local evidence bundles are excluded from the public site.

### Further reading

- [Training data and overlap](TRAINING.md) · [Writer and reminder experiment](WRITER.md)
- [Reader and learned gate](READER.md) · [Benchmark results and privacy replay](BENCHMARK.md)
- [Memory and copying](AUXILIARY.md) · [Informal wording](wild/RESULTS.md) · [Advice](tips/METHOD.md)
- [Repetition after a setback](setback/METHOD.md) · [Reproduction and rollback](REPRODUCE.md)

## Next experiment

Train on conversations that include the writer’s own earlier replies. Vary how people express disappointment, give a new person a role or return to a subject. Keep entire wording families and scenarios out of training. Compare against an equally sized run of ordinary text and reserve a blind human review for relevance and naturalness. Adding a sadness cue on its own changed none of the 32 repeated replies. In 27 cases the repeated sentence was already outside the writer’s recent context.
