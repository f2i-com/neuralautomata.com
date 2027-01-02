# Language NCA 1.13 lab

Open [Language NCA 1.13](Language%20NCA%201.13.html) in a current browser. The standalone file includes the trained models, cellular rule, fonts, SoftN XDB service and licences. The [development page](index.html) uses the other files in this directory.

![A proposed correction changes Alice’s city from Perth to Sydney. The two-read answer stays Perth until the user approves the change.](preview.png)

## Compare two kinds of doubt

Mia saved three facts in 2012. Lance trusts Alice, Alice lives in Perth and Dana lives in Darwin. The reader follows Lance’s trust relationship to Alice and looks up her city. Try these examples with the starter memory.

| Choose | Message | What to look for |
| --- | --- | --- |
| **Doubt a fact** | I am unsure about where Alice lives. | The lab asks about Mia’s saved report that Alice lives in Perth. Every reply leaves that report intact. |
| **Unrelated doubt** | I am unsure about where I parked. | The lab leaves the saved facts alone and asks no question. |
| **Correct a fact** | Correction, Alice lives in Sydney, not Perth. | The proposal shows the old and new cities. The answer remains Perth until you approve the correction. |

Open **Inspect the model’s decisions** to see the first message classification, links to prior evidence and any proposed writes. Scores can be wrong even when high. These examples were chosen during development.

## Save a correction and check history

1. Choose **Correct a fact**. Compare the two values and check that Mia is the source and 2018 is the report year.
2. Choose **Review changes**. The change starts unchecked. Tick it and choose **Write to XDB**. The latest answer becomes Sydney.
3. Choose **2017** and then **2019** under **Ask memory**. The reader returns Perth and Sydney respectively.
4. Open **XDB log**. Record 1 remains in history. Select record 4 to replay the update in **Cell grid** over seven ticks.
5. Choose **New chat** and switch the source to Jin. Send “Alice lives in Hobart.” If you approve this independent report, **Latest** returns Conflict. Mia’s records remain available.

**Reset lab** restores the three starter records. Try **More examples** to check a tentative replacement, a correction that omits Alice’s name, or doubt about a pending fact.

## Try your own conversation

Choose one speaker and year for a draft. Use up to twelve one-line messages, each with at most 180 characters and 48 tokens including punctuation. Use up to six statements. See **Names & values** for registered people, relationships and supported values. Avoid competing updates to the same person and field. Editing, adding or removing a turn or changing the source or year clears earlier replies.

The reader sees approved memory only. Sending a message classified as a question runs it against that memory. Select the question label to ask it again.

For a *proposed change*, **Yes** makes it eligible for review. **No** and **Not sure** skip it. For a *check of an existing fact*, all three replies keep the fact. If the record is wrong, start a new chat and give the correction explicitly. Only changes selected in the final review are written. **Cancel** leaves memory unchanged. After a successful write the draft locks. Select a preset or **New chat** to continue.

**Clear memory** empties this tab. Reloading discards edits. **Export XDB** downloads the raw image. The [Python adapter](../xdb18.py) can reopen it with `apply_file(path)`. Each approved record retains the conversation in plaintext, including questions and skipped claims. Evidence can also include an earlier record and a confirmation reply. Use fictional data.

## Build and test

Run from the experiment directory.

~~~sh
python -B viewer/pack.py
python -m pip install playwright
python -m playwright install chromium firefox webkit
python -B viewer/test_viewer.py --browser chromium --capture
python -B viewer/test_viewer.py --browser firefox
python -B viewer/test_viewer.py --browser webkit
~~~

The tests compare the packed HTML with the source and run both entry points with network access blocked. They cover saved and pending facts, unrelated doubt, corrections, selective approval, stale replies, historical reads, independent sources, grid replay, XDB reopening, clearing, resetting and narrow displays. Chromium also checks the exported file.

## Checking replacement direction

For instructions using “replace”, the review step checks that the value before “with” matches the saved value and the value after it matches the proposal. A mismatch blocks review. The model can also miss the instruction entirely. Restate the full correction with the person's name, field and new value. This safeguard was added after the independent study.
