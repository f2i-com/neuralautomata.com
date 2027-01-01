# Recall NCA 1.7 lab

Open [Recall NCA 1.7.html](Recall%20NCA%201.7.html) in a browser. The single file includes both language engines, the reader experiment, model weights, fonts and licences. Everything runs locally. Your edits stay in the tab unless you use **Export setup** to save a JSON file. Reloading resets both experiments.

## Check the direction of a relationship

The opening chat includes “Davi is the one Maël follows.” Choose the three questions beneath the arrow.

| Question | 1.6 | 1.7 |
| --- | --- | --- |
| Who does Maël follow? | Unknown | Davi |
| Who follows Davi? | Maël | Maël |
| Who does Davi follow? | Maël | Unknown |

The middle row alone can mislead. **Compare readings** shows how 1.6 stored Davi as the follower. **Inspect question** shows that 1.6 then read Davi’s outgoing relationship when asked who follows Davi. Those two mistakes cancel for one question. In 1.7, Maël is the follower. The incoming question checks who has Davi as the top answer in their outgoing field. Multiple people can match, and a disputed field has no single confirmed target.

The outgoing scores are model probabilities over 28 possible values, Unknown and Conflict. For incoming questions the scores show each person’s support for the target separately. They need not add to 100%. A high score cannot guarantee that the original words were understood.

## Try a conversation

- **One-word replies** shows how “Perth.” attaches to Ken’s question about Rosa. “What about Luna?” carries the field to another person. Click “Sydney.” and ask the suggested question to check both names.
- **Catching up** mixes a greeting, two joined facts, small talk, a correction and a tentative claim. Ask “Who does Eira trust?” to test whether the tentative claim changed anyone’s report.
- **Several followers** asks an incoming question with two answers. **Conditional claims** checks that an if-statement leaves the field unknown.
- **Three accounts** starts with a conflict. Add “Ana: I take that back.” to withdraw one speaker’s report. **People & facts** compares all six fields and links back to the questions.

**Edit text** accepts up to 96 nonempty lines. Use a single name followed by a colon for each speaker. Select a turn to inspect its readings, including any split clauses. The question box runs both systems from scratch on the same transcript. The arrows show the selected turn, even when a later turn has updated that fact.

The grid supports 16 people and eight speakers. Its six fields are favourite colour (red, blue, green or gold), home city (Sydney, Perth, Hobart or Darwin), job (baker, nurse, pilot or teacher), trusts, helps and follows. The final three point to people. The model can misread unfamiliar phrasing, pronouns and context. **Skipped** marks an unaccepted reading. **Aside** means the input was treated as conversation without a confirmed report.

## Compare three readers

**Readers** opens an independent experiment with a controlled question about Will. It starts after the reports have reached the grid. Selecting a reader changes the chart and pooled evidence. The English experiment always uses sum and clip.

1. Start at **Shared transplant**, eight speakers, seed 1, wait 21. All eight speakers report Maya. The input cell gets Bill’s value for each speaker. After 21 silent ticks and seven query ticks the readout contains about 0.501 Maya and 0.499 Bill in every row. Sum and clip saturates at one for each name and predicts Conflict at 99.79%. Maximum and scaled maximum narrowly prefer Maya at 34.04%. Their avoidance of a false conflict still leaves substantial uncertainty.
2. Choose **Weaken one side**. The default wait is 12. One speaker reports Maya and seven report Bill. Weakening the Bill rows leaves about 0.163 per row at readout. Sum and clip still detects real disagreement. Both maximum readers choose Maya and miss the conflict.
3. Try **Copy a mixed state**. It copies the shared transplant’s tick 28 readout to every cell, so the mixture stands still. Compare the independent detector’s movement prediction with the opening trial. **Withdraw reports** exposes its failure on empty evidence. The detector missed every Unknown case in its held-out test. It has no vote in the reader answers.

Tap a cell to include or exclude it from the edit. The input is at top left and the readout is at bottom right. Each tile shows the leading initial and mean contribution across speakers in percent. The bars encode both amounts. The table gives separate evidence by speaker at readout. **Hold edited cells fixed** reapplies the edited values after every tick. The wait slider, chart and play controls visit 65 independent probes. Each starts from the same edit, then runs the indicated wait and a seven-tick question. Select any of five frozen models. **All scores** groups the other 26 candidate slots into one total.

## Rebuild and verify

From the project directory, use the following commands after generating the engines.

~~~sh
python -B viewer/pack.py
python -X utf8 -B viewer/test_viewer.py --preview
python -X utf8 -B viewer/test_viewer.py --browser firefox
python -X utf8 -B viewer/test_viewer.py --browser webkit
~~~

Packaging uses the Python standard library. The tests require Python Playwright with local browsers. Chrome is the default. Use `--executable` to specify a browser path. The suite checks offline operation at 1366, 820, 375 and 320 pixels, including keyboard and touch interactions, score dialogs, transcript edits, reader controls, the detector and JSON replay. Chrome and Firefox open the source index at 820 pixels and the standalone file at other widths. Windows WebKit loads the standalone contents in memory to avoid restrictions on offline file navigation.

For programmatic replay, pass a conversation export’s `transcript` and `question` to `Recall17.run(transcript, question)` or `Recall16.run(transcript, question)`. For an exported reader trial, use `RecallReaders.run(setup.readers)[setup.readers.wait]` and inspect the named reader in that frame. The build embeds the [1.6 engine](../base/viewer/engine.js), [1.7 engine](engine.js), [controlled readers](../readers/engine.js) and [asset licences](assets/).
