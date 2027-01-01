# Language NCA 1.10 lab

Open [Language NCA 1.10](Language%20NCA%201.10.html) in a current browser. This single page includes the models, fonts, cellular rule, SoftN XDB service and licences. The [development page](index.html) needs the other files in this directory. Both run locally.

![The writer asks about Dana’s city and leaves Alice’s proposed change for review. The stored answer is Perth.](preview.png)

## Find the uncertain claim

Mia’s three starter records are from 2012. Lance trusts Alice, who lives in Perth. Dana lives in Darwin. The question “Where does the person Lance trusts live?” follows two links and initially answers Perth.

1. **Dana uncertain** presents “Alice lives in Sydney, but Dana might live in Hobart.” Check who appears in the question. As the speaker, choose **Not sure**.
2. Choose **Review changes**. Verify the reporter, year, earlier value and proposed city for Alice. Tick just the change you mean to approve, then choose **Write to XDB**. The answer becomes Sydney. Ask “Where does Dana live?” to check that Darwin is still on file.
3. Choose **2017** to run the original question at an earlier date. The answer is Perth. Use **Latest** to return to Sydney.
4. Select **Alice uncertain** and check which claim needs a reply now. **Both uncertain** requires an answer to each question. A Yes can qualify the corresponding change for review. No and Not sure both skip it. Neither erases an earlier record.
5. Change the text, source or year and observe the replies clear. Try **More examples → Doubt at the end** to see how the writer interprets a qualification that follows both claims.

The presets are development examples. For a custom report, open **Names & values**. Use one or two short claims, each with a named person and a separate target. The three directed relationships are trusts, helps and follows. The three attributes are city, colour and job.

## Review what will change

The writer may propose a claim for review, ask a question or withhold it. Each question applies only to its claim. Every question needs a reply before the final review. Individual changes start unchecked. Only check facts you mean to save. Cancel leaves the ledger unchanged. To revisit a skipped claim after writing, select the preset again or edit the report.

**Inspect predictions and compare 1.9** shows the earlier writer’s proposal, 1.10 scores, predicted claim and cue spans, and resolved actions before final review. Offsets count Unicode code points from zero and exclude the end of the range. The model can put an uncertainty cue on the wrong claim or miss it entirely. Check the wording and the source even if the scores are high. The lab cannot verify a real-world fact.

## Explore XDB and the cell grid

* Change the source from Mia to Jin and report a different value for the same field. Different source values produce **Conflict**. An unknown record produces **Unknown**. Later reports can revise a source’s earlier value. The latest write wins for the same source and year. **Retraction** clears Mia’s trust report for Lance from 2024 onward even if its prior value differs. It leaves the earlier reports intact.
* Open **XDB log** for the accepted actions, reporter, effective year and source text. The replay follows the cutoff in the last question. A write for a later year is present in the log even when that question excludes it.
* Select an eligible record number to follow its operation on the four-by-four **Cell grid**. The travelling pulse reaches the bottom-right cell on tick seven. Select a cell to see each tick’s strongest channel.
* **Clear memory** empties this tab. **Reset lab** restores its three starter records. Reloading discards edits. **Export XDB** downloads the raw image, which the [Python adapter](../xdb18.py) can reopen with `apply_file(path)`. An accepted record can contain the entire input, including a second claim you skipped and any clarification transcript attached to that action. Use fictional examples.

## Build and test

Run these commands from the experiment directory.

~~~sh
python -B viewer/pack.py
python -m pip install playwright
python -m playwright install chromium firefox webkit
python -B viewer/test_viewer.py --browser chromium --capture
python -B viewer/test_viewer.py --browser firefox
python -B viewer/test_viewer.py --browser webkit
~~~

The tests compare the packed HTML with the source and run both entry points with network access blocked. They check question targeting, selective changes, forced clicks, cancelled reviews, invalidated replies, historical reads, conflicts, grid replay, XDB reopening, clearing, resetting and narrow displays. Chromium also checks the exported file.
