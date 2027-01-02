# Language NCA 1.15 lab

Open [Language NCA 1.15](Language%20NCA%201.15.html) in a current browser. The standalone file includes the trained models, cellular rule, fonts, SoftN XDB service and licences. The [development page](index.html) uses the other files in this directory.

![A proposed correction changes Alice’s city from Perth to Sydney. The two-read answer stays Perth until the user approves the change.](preview.png)

Both entry points use the second training phase of 1.15, with the [context weights](context/heads115.js) and [writer](context/writer115.js). The original [weights](heads115.js) and [writer](writer115.js) remain in the source archive for comparison. The lab loads only the second phase.

## Is the speaker asking for a change?

Mia saved three facts in 2012. Lance trusts Alice, Alice lives in Perth and Dana lives in Darwin. The reader follows Lance’s trust relationship to Alice and looks up her city. Try the three pairs before approving any changes.

| Choose | First message | Comparison |
| --- | --- | --- |
| **Quotes** | Replace "Perth" with "Sydney". | Jin said, "Replace Perth with Sydney." |
| **Mixed question** | Did I say Perth? Sorry, I meant Sydney. | Did I say Perth or Sydney? |
| **Direction** | Choose Sydney and leave out Perth. | Choose Perth and leave out Sydney. |

The first column of messages should propose a change to Sydney. In the comparison column, Mia reports another speaker’s words, asks a question or names the city already on file. None should create a new record. Use **Try report**, **Try question** or **Swap cities** to put the comparison message in the editor. The examples were chosen during development.

The **Compare** line runs the same model on the alternative message with the same saved records, source and year. Changing the message clears previous replies and leaves XDB unchanged. In a single message of your own, try **Swap values** if the model identifies two distinct values and each occurs exactly once. This exchanges literal words. Check the grammar after swapping them.

Open **Inspect the model’s decisions** to compare the initial message classification with the inferred intent and destination. A high score can still accompany a mistake. A separate review check can block a proposal. When this happens, the inspector shows the original prediction. Check the displayed speaker, person, field and destination before approving anything.

## Compare two kinds of doubt

Under **More examples**, choose **Follow-up**. Two new statements about Orla are pending. A speaker who cannot remember where Orla lives should get a question about the city. The colour should stay ready for review. Select **Switch topic**. Uncertainty about parking should leave both facts ready.

Under **More examples**, choose **Check a saved fact**. The model checks Alice’s city in Mia’s earlier report. Try any answer, then use **Switch topic**. Neither a reply to this check nor a remark about parking should change memory.

## Save a correction and check history

1. Choose **Quotes**. Compare the two values and check that Mia is the source and 2018 is the report year.
2. Choose **Review changes**. The change starts unchecked. Tick it and choose **Write to XDB**. The latest answer becomes Sydney.
3. Choose **2017** and then **2019** under **Ask memory**. The reader returns Perth and Sydney respectively.
4. Choose **Direction**. Sydney is now the saved value. Try **Swap cities** to see a proposal to restore Perth without approving it.
5. Open **XDB log**. Record 1 remains in history. Select record 4 to replay the update in **Cell grid** over seven ticks.
6. Choose **New chat** and switch the source to Jin. Send “Alice lives in Hobart.” If you approve this independent report, **Latest** returns Conflict. Mia’s records remain available.

**Reset lab** restores the three starter records. Try **More examples** to check a tentative replacement, a correction naming Alice, or doubt about a pending fact.

## Change the person on the path

After resetting, choose **Change who is trusted** under **More examples**. Mia’s report that Lance trusts Alice supplies the subject and field for “Dana, not Alice.” Try **Swap names** in both directions. Approve the change to Dana and rerun the starter question. The reader now follows Lance’s trust link to Dana and returns Darwin. Neither city changed.

## Try your own conversation

Choose one speaker and year for a draft. Use up to twelve one-line messages, each with at most 180 characters and 48 tokens including punctuation. Use up to six statements. See **Names & values** for registered people, relationships and supported values. Avoid competing updates to the same person and field. Editing, adding or removing a turn or changing the source or year clears earlier replies.

The question panel reads approved memory only. Sending a question runs it through the 1.7 reader. The reader may decline unfamiliar questions. Sending a message that combines a question with a correction can propose the change for review while leaving the question panel intact. Selecting a comparison previews the alternative. It does not run a new memory query.

For a *proposed change*, **Yes** makes it eligible for review. **No** and **Not sure** skip it. For a *check of an existing fact*, all three replies keep the fact. If the record is wrong, start a new chat and give the correction explicitly. Only changes selected in the final review are written. **Cancel** leaves memory unchanged. After a successful write the draft locks. Select a preset or **New chat** to continue.

**Clear memory** empties this tab. Reloading discards edits. **Export XDB** downloads the raw image. The [Python adapter](../xdb18.py) can reopen it with `apply_file(path)`. Each approved record retains the conversation in plaintext, including questions and skipped claims. Evidence can also include an earlier record and a confirmation reply. Use fictional data.

## Build and test

Run from the experiment directory.

~~~sh
python -B viewer/pack.py
python -m pip install playwright
python -m playwright install chromium firefox webkit
python -B viewer/test_viewer.py --browser chromium --capture
python -B viewer/test_viewer.py --browser chrome
python -B viewer/test_viewer.py --browser firefox
python -B viewer/test_viewer.py --browser webkit
~~~

The tests compare the packed HTML with the source and run both entry points with external network access blocked. They cover quoted values, reported speech, corrections after questions, direction changes, literal evidence spans, saved and pending facts, unrelated doubt, selective approval, stale replies, historical reads, independent sources, grid replay, XDB reopening, reset and widths down to 320 pixels. Chrome and Chromium also check the exported file.

## Before approving a proposal

A review check can block instructions that look like retellings or point to conflicting values. It can also reject a real edit such as “Keep Perth? I meant Sydney.” Restate the complete fact if that happens. Hypotheticals can still reach confirmation. For example, “If Alice moved from Perth to Sydney, we'd need to update her address” can prompt a question even though no move was reported. Decline or skip the change to keep Perth.
