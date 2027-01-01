# Recall NCA 1.6 · Offline lab

[Open the standalone lab](Recall%20NCA%201.6.html) · [Conversation preview](preview.png) · [Transplant preview](transition.png) · [Study](../README.md)

Open the HTML in a browser. The conversation comparison and memory experiment both run locally. No server, account or network connection is needed. Keep a copy of **Export setup** if you want to preserve an example before changing the transcript or closing the page. The JSON contains the typed text.

## Follow an update

1. In **Correcting a detail**, Noor reports that Zoë lives in Perth. Three turns later Noor says “Actually, make that Hobart.” Recall 1.5 skips the correction and answers Perth. Recall 1.6 uses Noor’s earlier subject and answers Hobart.
2. Select the final line and choose **Compare readings**. Use **Inspect all turns** for the whole transcript. A confident answer can come from an earlier fact when a later statement is skipped or misread.
3. Ask “What does Zoë do for work?” Both models should answer pilot. **People & facts** shows each answer from 1.6. A shaded cell has a different answer in 1.5. Select a cell to ask the same question in both versions.
4. Choose **Following a pronoun** to see how the latest subject affects a question. **Taking back a claim** retracts just one speaker’s report. In **An unfamiliar update**, see whether the model picks up the new name after “these days”.

**Edit text** accepts up to 96 lines. Put a speaker’s name before a colon and use one short sentence per line. You can also append a line below the transcript. The lab replays the conversation on each change. The question in the answer box is a separate probe. If a question should affect later context, put it in the transcript.

The dialogue system has room for 16 people and eight speakers. Use single-token names. The six fields are favourite colour, home, job, trusts, helps and follows. The first three use red, blue, green or gold, Sydney, Perth, Hobart or Darwin, and baker, nurse, pilot or teacher respectively. Person-valued relationships use registered names. An accepted report can allocate a new name. A question by itself allocates no slots.

A later claim replaces that speaker’s report for the same person and field. A retraction removes only the speaker’s own report. Disagreement means **Conflict**, even with a majority. No active reports means **Unknown**. **Skipped** means the reader could not accept the sentence. Pronoun and correction cues can still point to the wrong person or field.

## Follow an edit through the grid

**Transplants** opens an independent experiment using frozen Recall 1.4 weights. These controls do not affect the English conversation. The recipient starts with A and B reporting that Will trusts Maya. Both donor reports name Bill. An operator changes only the selected field in the chosen cells and banks. Each quiet tick mixes the local memory with its upstream neighbours. The input corner has no upstream neighbour.

* At **0** the default frozen reader predicts Maya. At **21**, the answer is scored at tick 28. Both banks contain nearly equal parts Maya and Bill, and the two banks match. Seed 1 assigns Conflict a probability of 77.66%. The new reader estimates agreement and flags the evidence as **Unsettled**. At **64**, Bill wins.
* **Invert mask** changes the other 15 cells and reverses the endpoints. Tap individual cells to adjust the outlined mask. The upper-left cell is the input and the lower-right cell is the reader. The maps show Bill’s contribution in percent before asking. The bars show both names’ contributions at the reader after the seven query ticks.
* Try **Genuine disagreement**. The sources now give different reports. **Ordinary correction** makes both report Bill. **Stable mixed copy** starts with the same local mixture as the default read at tick 28, replicated across the grid. **Both reports withdrawn** leaves no evidence. These controls start directly from those states and ignore edit settings.
* **Inspect scores** separates the frozen answer, the new estimate of agreement and the new estimate of continued movement. **Confirmed** means the sources appear to agree. A stable mixture still need not single out a name. The headline shows Unsettled at a movement score of 50% or above. Source conflict and movement can coexist.
* **Play** advances the wait. Pause, use the step buttons, select a point on the chart or use the slider with arrow keys. Every wait has its own independent query. **All five seeds** recomputes all five curves for the current settings. Select a seed to inspect it.

The two-source curves are evaluated from the active checkpoint weights on the target projection. The other 63 settled fields are scored separately. The model can be wrong on weak edits. In particular, zero mixing is outside the training rates. The new reader has access to current, recent and upstream evidence, but it does not see the selected mixing rate or the future.

## Rebuild and test

From the 1.6 project directory, use the bundled engines and run the following commands.

~~~sh
python -B viewer/pack.py
python -X utf8 -B viewer/test_viewer.py --preview
python -X utf8 -B viewer/test_viewer.py --browser firefox
python -X utf8 -B viewer/test_viewer.py --browser webkit
~~~

The packer uses only Python. It embeds [the two language systems](engine.js), [the transplant engine](../transition/engine.js), the interface, fonts and [licences](assets/). The test suite requires Python Playwright and matching local browsers. Chrome is the default. Use `--executable` to specify a browser binary when needed.

The suite checks widths of 1366, 820, 375 and 320 pixels offline. Chrome and Firefox exercise the unpacked index at 820 and the standalone file at the other widths. WebKit loads the standalone HTML in memory because it can reject local file navigation when offline. Tests cover corrections, pronouns, retractions, rejected sentences, the facts table, both readers, masks, timing, keyboard and touch controls, score details, all five seeds and replaying exported inputs through the engine.
