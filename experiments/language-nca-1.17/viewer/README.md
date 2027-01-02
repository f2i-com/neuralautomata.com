# Language NCA 1.17 lab

Open [Language NCA 1.17](Language%20NCA%201.17.html) in a current browser. The standalone file includes the trained models, cellular rule, fonts, SoftN XDB service and licences. The [development page](index.html) uses the other files in this directory.

![Mia withdraws her objection. The model asks for confirmation while Perth remains the saved city.](preview.png)

## What did Mia withdraw?

The starter records are from 2012. Lance trusts Alice, Alice lives in Perth and Dana lives in Darwin. The reader follows Lance’s trust relationship to Alice and looks up her city. All comparisons use the same saved facts.

| Example | What to look for |
| --- | --- |
| **One word** | Mia says “I withdraw my objection.” The speaker still needs to confirm Sydney. Choose **Try request** to swap a single word. Withdrawing the request leaves nothing to review. |
| **Go ahead** | Mia says “I withdraw my objection. Go ahead with the change.” Select **Remove instruction** to see why the extra sentence matters. |
| **Withdraw request** | Mia asks for a correction, then explicitly withdraws the request and asks to keep the original. |
| **More examples → Someone else** | Mia reports what a friend said. Check whether the model treats the friend’s words as authority to change Mia’s record. |

In **One word**, try **No** or **Not sure** first. Both keep Perth. Answer **Yes** to make the update eligible for review. Only selecting it during review and pressing **Write to XDB** changes memory. Swapping a message clears earlier answers. For a new comparison after writing, use **Reset lab**.

Open **Inspect the model’s decisions** to see what the model thinks the speaker withdrew and whether they also gave an instruction. The inspector gives a score for each prediction. The application can withhold an edit even when the model gives it a high score. Check the proposal and the full conversation yourself.

Both entry points use the [withdrawal model](stance/decision.js) and its [weights](stance/weights.js) alongside the [earlier reply model](decision/refine.js) and [review checks](commitment/review.js). Predictions run locally. The examples illustrate behaviours chosen during development. The reader remains at 1.7.

## Earlier examples

Choose these under **More examples**.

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

1. Choose **Go ahead**. Compare the two values and check that Mia is the source and 2018 is the report year.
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

After **One word**, send “Where does Alice live?” in the conversation. A standalone lookup goes to **Ask memory** and keeps the pending clarification. The reader sees only approved records. You can also try “Are you sure?” The 1.7 reader can decline the question while preserving the draft. A follow-up such as “Go ahead with the change.” goes back to the writer as another message.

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

The tests compare the packed HTML with the source and run both entry points with external network access blocked. They cover withdrawing objections and requests, separate confirmation and approval, reported withdrawals, suggestions, hypotheticals, reversals, agreement when the destination is already saved, quoted values, reported speech, corrections after questions, direction changes, literal evidence spans, saved and pending facts, unrelated doubt, selective approval, stale replies, historical reads, independent sources, grid replay, XDB reopening, reset and widths down to 320 pixels. Chrome and Chromium also check the exported file.

## Before approving a proposal

Use one proposed correction at a time. The writer can still misunderstand unfamiliar phrasing or which change a reply refers to. Read the whole conversation and compare the proposed value with the saved one. When the meaning is unclear, cancel review and restate the complete fact in a new chat.
