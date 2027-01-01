# Language NCA 1.7 browser lab

[Open Language NCA 1.7](Language%20NCA%201.7.html) in a current browser. The single file includes the trained weights, cellular rule, scripts, fonts and licences. Inference runs locally on the CPU. Developers can open [index.html](index.html) with the individual scripts and assets alongside it.

![The reader identifies ticket 2019, selects 2012, excludes two later reports and follows six reads to Perth](preview.png)

## Try the same question at four points in time

Start with **Ticket** and **ID + year**. The model reads 2019 as an identifier and 2012 as the year. Select a point on the timeline to rewrite the question. Each change runs the reader again. The same set of dated reports stays on file.

| Select | What changed | First read | Six-read answer |
|---|---|---|---|
| 2004 | Mia supplied the first reports. | Lance trusts Alice. | Vera lived in Darwin. |
| 2012 | Mia revised Vera’s city. | Lance trusts Alice. | Vera lived in Perth. |
| 2017 | Mia revised whom Lance trusts. | Lance trusts Dana. | Otis lived in Hobart. |
| 2022 | Mia revised Otis’s city. | Lance trusts Dana. | Otis lived in Sydney. |
| Latest | The explicit date drops out of the question. | Lance trusts Dana. | Otis lives in Sydney. |

Try **2019** as both the ID and the year. Even when the digits match, the two occurrences have different jobs. The answer should be Hobart. Select **ID only** and the answer should switch to Sydney. Select **1987** as the year to see what happens before the first report.

For a shorter example, choose three reads. In 2012 Lance trusted Alice, Alice helped Orla and Orla lived in Perth. The same question in 2017 leads through Dana to Mara in Hobart. Changing path length loads a shorter story with different endpoint records.

## Compare wordings and readers

* **Ticket**, **Intake slip**, **Request** and **Dossier** vary how the ID is introduced. **Dossier** puts it after the question. In **Request**, try **ID only** to see 1.7 read a question that 1.6 declines.
* **Compare wording** tests the combinations of ID and year with the same reports. A match requires the intended starting name, ordered fields and date. A correct plan can still encounter missing or conflicting reports. The examples were selected during development. See the [research results](../README.md) for broader measurements.
* **1.7** uses a learned number classifier to distinguish dates from IDs. The browser copies the selected year into the query. A separate support classifier and plan checks can still decline a question. The date check allows a single four-digit year from 1000 to 9999. The number scores in **Evidence** estimate the year label for each occurrence. They do not measure answer accuracy.
* **1.6** can decline or use the latest reports. It has no dated read operation. **Literal** uses the time predicted by 1.7, takes the links in printed order and puts the target last. This diagnostic bypasses the normal support check.
* The plan rows use an exact store. Select a row to replay the actual lookups on the grid for 1.7 or the exact store for 1.6 and Literal. **Compare readers** shows both stores for the same 1.7 plan. Select a numbered word or node to inspect an individual step.
* **Order** shows pairwise votes for the proposed operations. Wins determine rank, with ties broken by summed scores and then token position. The support check underneath concerns the wording. Editing a stored fact cannot change that score.

## Inspect the history

The experiment supplies structured records and a registry of names. The model receives the question and registry. The viewer executes the resulting plan.

1. Sort reports by effective year and then input order. A dated query includes the entire requested year. An undated query includes every report.
2. Replay each eligible write on a fresh cellular grid, including reports that a later write will replace. Each source, person and field has its own address. A revision replaces the previous value at that address. The exact store keeps the last eligible report at each address.
3. Use the same date for every lookup. Distinct sources with different values cause **Conflict**. No value causes **Unknown**. Either result stops the path. **Unsupported** means the reader declined the question before its first lookup.
4. Open **Evidence** to see active, replaced and excluded reports. Select any eligible date to replay that write in **Cell grid**. The travelling pulse reaches the bottom-right cell on tick seven. A stored value may still be visible there on tick one when revising an existing report. The displayed number is the largest activation across channels.

**Reroute in 2024** adds a later report that Lance trusts Alice again. Compare the answer for 2022 with Latest. **Change 2012 city** edits the recorded move from Darwin. **Remove links** and **Dispute links** affect the same step on both routes and are mutually exclusive. Check the steps as well as the city because different paths can reach the same answer.

## Ask your own question

Choose **Edit question** and use one registered starting name from the selected story. Try “Who does Lance trust as of 2012?” and “Who does Lance trust?” Press Enter to run, Shift+Enter for a line break or Escape to cancel. A custom question has no supplied reference plan. Edit its text directly to change the date. The timeline shows the resulting history. The reset arrow beside the question restores the selected preset.

**Save trace** exports the question, controls, decoder decisions, predicted time, reports, grid frames, answers and wording comparison as JSON. Token indices start at zero in the file and one in the interface.

## Build and test

From the Language NCA 1.7 experiment directory run

~~~sh
python -B viewer/pack.py
python -m pip install playwright
python -m playwright install chromium firefox webkit
python -B viewer/test_viewer.py --browser chromium
python -B viewer/test_viewer.py --browser firefox
python -B viewer/test_viewer.py --browser webkit
~~~

Use `--browser chrome` for an installed Chrome or `--executable PATH` for another Playwright executable. Add `--capture` to refresh the preview. The tests check that the offline HTML matches its sources, then open both entry points with web requests blocked. They cover out-of-order and same-year revisions, disagreement, future exclusion, independent ID and year controls, edits, custom questions, grid playback and narrow layouts. Chromium and Chrome also check trace export and 768 combinations of example, wording, path length and evidence. Some examples share the same year-only and current questions.
