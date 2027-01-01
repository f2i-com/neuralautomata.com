# Language NCA 1.11 lab

Open [Language NCA 1.11](Language%20NCA%201.11.html) in a current browser. The standalone HTML includes the trained models, cellular rule, fonts, SoftN XDB service and licences. The [development page](index.html) uses the other files in this directory. Both run locally.

![Mia qualifies Dana’s job after talking about Alice’s city. The lab asks about Dana while the saved answer is still Perth.](preview.png)

## Change what the speaker doubts

The starter memory holds three statements by Mia from 2012. Lance trusts Alice, Alice lives in Perth and Dana lives in Darwin. The reader follows two facts to answer “Where does the person Lance trusts live?”

1. Choose **By topic**. The numbered turns are a draft for 2018. Mia reports that Alice lives in Sydney and Dana works as an artist. Only later does she say “The city is right, but I’m not sure about the job.” The model asks about Dana’s job. Look for the highlighted words that connect the later message to each earlier fact.
2. Answer **Not sure**. Select **Review changes**. Check the previous value for Alice’s city. Tick the move to Sydney and choose **Write to XDB**. The answer changes from Perth to Sydney. Ask “What is Dana’s job?” The answer remains Unknown.
3. Select **2017** to run the original question before the move, then **Latest** to see Sydney again.
4. Choose **By name**. Mia now doubts what she said about Alice. Reverse the earlier messages and check which person gets the question. Repeat with **By order**. “First fact” refers to the earliest claim, even if a greeting comes first.
5. Under **More examples**, try **Unclear which**, **Both uncertain**, **Unrelated doubt** and **More turns**. Open **Inspect how the model linked the turns** to compare the initial 1.10 decisions with 1.11 after the later message. The scores can be wrong. The examples were selected during development.

## Edit a conversation

Use two to six facts from one source. Enter one complete statement per turn with explicit names and values from **Names & values**. You can add asides that contain no registered names or values, up to twelve earlier turns in total. Keep each message within 180 characters and 48 tokens including punctuation. The **Later** field is a separate message that qualifies earlier statements.

The model compares the follow-up with the claims from this draft. It keeps existing XDB records separate. Changing the speaker assigns the entire draft to that source. Each edit clears replies and closes an open review. For separate speaker histories during a chat, use [the Python session](../chat111.py).

## Approve only the facts you intend to save

Every question needs an answer before review. **Yes** makes only that change available for review. **No** and **Not sure** skip it and preserve earlier records. Held claims stay out of review. Check each proposed update with the speaker before ticking it. Cancel leaves XDB unchanged. Each approved action keeps the full conversation, including all skipped turns, in plaintext. A clarified action also includes its confirmation question and reply. Use fictional reports.

The **XDB log** lists saved events. Select a record number to replay the write on the **Cell grid**. Each field has its own grid for a given person and source. The travelling pulse reaches the bottom-right cell on tick seven. Pick a cell to inspect its activity across ticks.

**Clear memory** empties the tab. **Reset lab** restores the starter records. Reloading discards edits. **Export XDB** downloads a raw image that the [Python adapter](../xdb18.py) can open with `apply_file(path)`. This image has no chat wrapper.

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

The tests compare the packed HTML with the source and run both entry points with network access blocked. They check field and ordinal references with reversed turns, delayed qualifications, selective approvals, stale replies, cancelled reviews, historical reads, conflicts, grid replay, XDB reopening, clearing, resetting and narrow displays. Chromium also checks the exported file.
