# Language NCA 1.16 lab

Open [Language NCA 1.16](Language%20NCA%201.16.html) in a current browser. The standalone file includes the trained models, cellular rule, fonts, SoftN XDB service and licences. The [development page](index.html) uses the other files in this directory.

![Mia accepts a friend’s proposed move from Perth to Sydney. The answer stays Perth until the user approves the correction.](preview.png)

Both entry points use the [refined reply model](decision/refine.js) and its [weights](decision/weights.js). The lab loads these after the [1.16 writer](writer116.js), [original weights](heads116.js) and [1.15 writer](context/writer115.js). The [review checks](commitment/review.js) handle polite wording, conditional requests and withdrawals. All predictions run locally. The comparisons illustrate the model’s behaviour on examples chosen during development.

## When does the speaker commit to a change?

Mia saved three facts in 2012. Lance trusts Alice, Alice lives in Perth and Dana lives in Darwin. The reader follows Lance’s trust relationship to Alice and looks up her city. Try the three pairs before approving a change.

| Choose | Initial conversation | Switch |
| --- | --- | --- |
| **Suggestion** | A friend suggests changing Perth to Sydney. Mia agrees on turn 2. | **Try refusal** changes only the reply. Remove turn 2 to test the suggestion on its own. |
| **What if?** | Mia describes a possible move from Perth to Sydney. | **Try decision** replaces the hypothetical with an instruction. |
| **Changed mind** | Mia asks for Sydney and withdraws the request on turn 2. | **Try reversal** adds a third turn asking to proceed. **Undo last turn** returns to the withdrawal. |

To test direction, choose **New chat** with the starter records and send “A friend suggested changing Sydney to Perth.” Then send “I agree. Go ahead with that change.” Perth is already saved. A direction check should keep it in place and leave nothing to approve.

Try **Punctuation** under **More examples**. Select **Remove comma** and check that both versions propose Sydney. Change the line to “If Alice moves, replace Perth with Sydney.” The condition should leave the record untouched.

Choose **Cancel request** to withdraw an edit after a pause. Remove turn 2 to try an immediate cancellation. For a longer example, use “Where does Dana live?” as turn 2 and then send a new request after the cancellation. The model should offer only the new request for review.

The badge beside each message shows its predicted role. A speaker can agree to a change in the conversation. You still need to approve it separately before the reader can use it.

Under **More examples**, try **Still deciding** to see a reply that leaves the proposal open. Select **Add decision** to give Mia a third turn. Choose **Quotes** to compare quoted values with a quoted instruction. Choose **Mixed question** to compare a self-correction with a question. **Direction** swaps which city Mia wants to keep.

The comparison runs the same model on the alternative conversation with the same saved records, source and year. Changing the message clears previous replies and leaves XDB unchanged. In a single message of your own, try **Swap values** if the model identifies two distinct values and each occurs exactly once. This exchanges literal words. Check the grammar after swapping them.

Open **Inspect the model’s decisions** to see the proposal’s original turn, the decision and the original model prediction. The score belongs to that prediction. Rules can change the final label. For earlier examples you can inspect the message classification, speaker intent and destination. A high score can still accompany a mistake. A separate review check can block a proposal. When this happens, the inspector shows the original prediction. Check the displayed speaker, person, field and destination before approving anything.

## Compare two kinds of doubt

Under **More examples**, choose **Follow-up**. Two new statements about Orla are pending. A speaker who cannot remember where Orla lives should get a question about the city. The colour should stay ready for review. Select **Switch topic**. Uncertainty about parking should leave both facts ready.

Under **More examples**, choose **Check a saved fact**. The model checks Alice’s city in Mia’s earlier report. Try any answer, then use **Switch topic**. Neither a reply to this check nor a remark about parking should change memory.

## Save a correction and check history

1. Choose **Suggestion**. Compare the two values and check that Mia is the source and 2018 is the report year.
2. Choose **Review changes**. The change starts unchecked. Tick it and choose **Write to XDB**. The latest answer becomes Sydney.
3. Choose **2017** and then **2019** under **Ask memory**. The reader returns Perth and Sydney respectively.
4. Under **More examples**, choose **Direction**. Sydney is now the saved value. Try **Swap cities** to see a proposal to restore Perth without approving it.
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

The tests compare the packed HTML with the source and run both entry points with external network access blocked. They cover suggestions, hypotheticals, reversals, agreement when the destination is already saved, quoted values, reported speech, corrections after questions, direction changes, literal evidence spans, saved and pending facts, unrelated doubt, selective approval, stale replies, historical reads, independent sources, grid replay, XDB reopening, reset and widths down to 320 pixels. Chrome and Chromium also check the exported file.

## Before approving a proposal

Use one proposed correction at a time. The writer can still misunderstand unfamiliar phrasing or which change a reply refers to. Read the whole conversation and compare the proposed value with the saved one. When the meaning is unclear, cancel review and restate the complete fact in a new chat.
