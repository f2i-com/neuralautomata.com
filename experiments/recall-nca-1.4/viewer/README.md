# Recall NCA 1.4 · Relationships and conflict

[Open the standalone lab](Recall%20NCA%201.4.html) · [Preview](preview.png) · [Study](../README.md)

Open the HTML file directly in a browser. It contains the inference code, trained parameters from the main seed 1 checkpoint, controls, mark, fonts and licences. It runs locally without a server.

## Try a disagreement

1. In **Two sources disagree**, source A reports that Will trusts Maya. Source B reports that Will trusts Bill. The two source records under the question point back to the relevant turns. Select **Turn 1** or **Turn 6** to inspect the grid as the report arrives.
2. Select the text of turn 6. Change **Value** from Bill to Maya and save. Both sources now agree on Maya. To keep the original report and add a correction instead, try **A correction**.
3. Select **Check all four** to ask about Will’s colour and whom he trusts, helps and follows. Each row uses a fresh run of the same conversation. Select a relationship to inspect that answer.
4. Choose **Add distractions**. It adds up to eight turns, including unconfirmed mentions about the current question and reports about other questions. Other answers can change. The expected answer for the selected question stays the same.
5. In **96 turns**, two sources report that Rosa trusts Hugo. The next 94 turns contain distractions. Try **Cut messages** and **Erase all state** to see what information the reader needs.

To build a new case, choose **One report**, edit it and use **Add turn**. Select a turn’s text to edit or delete it and its number to jump to that tick. Edits last until you choose a different conversation or reload the file.

## What the task measures

The editor accepts one to 96 structured turns. The sentences on screen represent four fields — turn type, person, relationship and optional value. There are 16 names, four relationships and two sources. **Likes** takes one of red, blue, green or gold. **Trusts**, **helps** and **follows** each take one name. The same person can have an answer for each of the four relationships. The experiment tests this fixed vocabulary and one value per source and question.

A new report replaces only the reporting source’s previous answer to that question. A retraction withdraws only that source’s answer. **Maybe**, **Asks**, **Jokes** and **Chat** carry no authority. The interface independently checks the latest report from each source across the entire conversation.

| Current reports | Expected answer |
| --- | --- |
| Neither source has a report | Unknown |
| Only one source has a report | Its value |
| Both report the same value | Their shared value |
| The two values differ | Conflict |

The grid receives the encoded turns and question. It never receives these reference records or the expected answer. The examples are individual tests. See the [study](../README.md) for the broader evaluation.

## Read the playback

One turn enters the upper-left cell per tick. On the timeline, blue and teal identify sources A and B, grey marks unconfirmed mentions, black marks the question and pale blue marks six quiet ticks. The predictions and grids follow the selected tick. Only the final prediction is scored, when the question reaches the lower-right reader in an intact grid.

**Messages** shows the length of the incoming key, one for a message and zero for silence. **Memory** shows the combined Frobenius norm *m* of each cell’s two memory matrices, scaled to *m* / (1 + *m*). Equal magnitudes can represent different contents. Select a cell to inspect both readings.

The chart shows the two highest-scoring names or colours, Unknown, Conflict and the combined probability of the remaining names and colours. **All 22 probabilities** shows each output separately, sorted by probability.

**Cut messages** disables all links throughout the run. **Erase all state** clears memory and travelling signals just before the final question enters. The question itself is still visible at the input on that tick.

## Rebuild and test

Run these commands from the 1.4 directory with the included `viewer/engine.js`.

~~~powershell
python -B viewer/pack.py
python -X utf8 -B viewer/test_viewer.py
~~~

The packer uses only the Python standard library. To regenerate the engine from `runs/main/seed-1.pt`, run `python -B export.py` with the study dependencies before packing.

The tests require Python Playwright and installed Chrome by default. The optional `--browser` argument also accepts `chromium`, `firefox` or `webkit` with the corresponding Playwright browser installed. They exercise widths of 1366, 820, 375 and 320 pixels offline, check editing and playback, compare the grids and chart with engine output and test all three modes. WebKit reads the standalone HTML into memory because its offline mode can reject local file navigation.

[Font licences and Neural Automata mark](assets/)
