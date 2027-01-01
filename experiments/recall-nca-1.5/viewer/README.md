# Recall NCA 1.5 · Language and memory

[Open the offline lab](Recall%20NCA%201.5.html) · [Preview](preview.png) · [Study](../README.md)

Open the standalone HTML file directly in a browser. It contains the parser, memory engine, reader, interface, fonts and licences. No server or internet connection is required. Editing a conversation or choosing a new question reruns the model locally. Switching examples or closing the page replaces that session.

## Try three speakers

1. Start with **Three speakers disagree**. Noor and Jin say Zoë trusts Émile. Ana says Zoë trusts Søren. The model predicts **Conflict**. Two votes for the same answer do not overrule one dissenting speaker.
2. Enter “Ana: I retract my claim about who Zoë trusts.” in the line below the transcript. Press Enter or **+**. The answer should become **Émile**.
3. Ask “Where does Zoë live?” and “What does Zoë do for work?” Expect **Perth** and **pilot**. The reader reports scores for the selected question. The 4 × 4 grid shows the largest evidence component for that field in each cell just before the query. The numbers are percentages of unit strength, independent of whether the speakers agree.
4. Select an individual transcript line to inspect its interpretation. **Inspect parsing** shows all lines and the question. **Edit text** lets you paste a conversation or change earlier sentences. A line marked **Skipped** was rejected. A valid-looking interpretation can still be wrong.

Try “Nadia: I live in Sydney.”, “Rui says Nadia helps Suki.” and “Suki: Maybe Nadia lives in Darwin.” Then ask “Where does Nadia live?” Reports without a speaker label can be attributed to Narrator.

**Following a pronoun** uses a rule that handles “she” when there is exactly one person in memory. Add another person and try the question again. **Eight speakers** tests a different limit. Seven speakers report Perth, one reports Darwin, and the ninth speaker has no free slot. Select the last line to inspect why it was skipped.

The lab handles short English sentences about favourite colours, locations, jobs, trust, helping and following. Colours are red, blue, green and gold. Cities are Sydney, Perth, Hobart and Darwin. Jobs are baker, nurse, pilot and teacher. Use one name per role and one sentence per line. Keep names within 32 characters. The editor accepts 96 turns, up to 200 characters each. The parser limit is 24 tokens. It can reject unusual phrasing or mistake an unfamiliar word for a name.

## Allocate and reuse a name

Choose **One name too many**. The seventeenth name, Mira, is refused. The question about her returns **Unknown**. In **People & facts**, check the 16 occupied slots. The registry allows eight speakers separately. A person can appear as both a speaker and a subject.

Use **Test reuse** to replace Will’s slot with a fresh name. Check the new row for stale values. The preview also clears references to the old name in other people’s fields. Select **Undo** to return to the original table. Select any answer on that table to ask the corresponding question. On a phone, swipe the table sideways to see all six fields.

## Change a memory directly

Choose **Sixteen people**, then **Memory edits**. The first report is that Will likes red. The intervention targets Noor’s report about Will’s colour. Its engineered donor value is green. It directly changes selected cells after six quiet ticks have cleared in-flight turns.

* **Input only** changes one cell. Expect **red** immediately and **green** after 64 quiet ticks.
* **Invert mask** selects the other 15 cells. Expect **green** immediately and **red** after 64 ticks.
* **Inspect all facts** shows the other 15 people, too. A crossed-out value marks a changed answer. Amber indicates a change outside the targeted field.
* **Replay**, pause, step or drag the slider. Each frame starts from the same transcript and uses the selected wait. The right grid shows the selected speaker’s donor component before asking. The corner brackets mark the input at upper left and the reader at lower right. Each question takes seven more ticks, even for the immediate result.
* Switch to **Erase whole cells once**. Try erasing only the reader. Then choose **Keep whole cells empty** to repeat the erasure on every tick, including the probe. The right grid now shows the largest evidence component for the selected field.

The edit is supplied by the operator. An intact upstream memory can influence the reader over time. Correct recall after an edit or erasure does not establish autonomous repair. Every comparison uses a fresh run, so this browser playback cannot measure interference between successive live questions.

**Export setup** saves a JSON file with the transcript, question and active experiment options. This file can include names you typed. To replay it programmatically, call `Recall15.run(setup.text, setup.question, setup.options)` in a browser that has loaded the engine.

## Rebuild and test

Run these commands from the 1.5 directory with the current `viewer/engine.js`.

~~~sh
python -B viewer/pack.py
python -X utf8 -B viewer/test_viewer.py --preview
python -X utf8 -B viewer/test_viewer.py --browser firefox
python -X utf8 -B viewer/test_viewer.py --browser webkit
~~~

The packer needs only Python. The tests require Python Playwright and the relevant browsers. They use installed Chrome by default. Use `--executable` with a local Playwright browser path if it is installed separately. Widths are 1366, 820, 375 and 320 pixels. With networking disabled, Chrome and Firefox use the unpacked files at 820 pixels and the standalone HTML at the other widths. WebKit loads the standalone HTML into memory because it can reject local file navigation offline. The checks exercise editing, rejection, query results, all 30 scores, cell data, masks, read timing, capacity, reuse, pointer and touch controls.

[Font licences and site mark](assets/)
