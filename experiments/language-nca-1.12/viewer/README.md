# Language NCA 1.12 lab

Open [Language NCA 1.12](Language%20NCA%201.12.html) locally in a current browser. This standalone file includes the trained models, cellular rule, fonts, SoftN XDB service and licences. The [development page](index.html) uses the other files in this directory.

![The writer recognises a follow-up about Alice’s colour, asks only about red and leaves her city available for review.](preview.png)

## Try the opening conversation

The starter memory contains three records from Mia in 2012. Lance trusts Alice, Alice lives in Perth and Dana lives in Darwin. The reader follows two stored facts to answer “Where does the person Lance trusts live?”

1. Choose **Same person**. Mia says Alice lives in Sydney and likes red. A little later she says “I am unsure about Alice’s colour.” Check the labels beside the messages. The model should ask about red and leave Sydney available for review.
2. Answer **Not sure**. Choose **Review changes**, check Alice’s proposed move from Perth to Sydney and select **Write to XDB**. The answer changes to Sydney. Ask “What colour does Alice like?” to see that her preference remains unknown.
3. Choose **2017** to read the earlier city, then **Latest** to return to Sydney. Select **More examples → Switch the doubt** to move the question to the city.
4. Compare **Same field**, **Linked people** and **More examples → Shared target**. Check the subject and direction of the question. Under **Linked people**, Dana is the person Alice trusts and the person who helps Vera.

## Send your own messages

Choose **New chat**. This clears the current draft and keeps stored records. Type a message at the bottom of the conversation and press **Enter** or **Send**. Try these turns one at a time.

~~~text
Ada lives in Perth.
Ada likes red.
Thanks for waiting.
I am unsure about Ada’s colour.
Where does Ada live?
~~~

The model assigns a type to each message without requiring a command. A question mark also directs a message to the reader. These labels are predictions, and mistakes can affect what the lab proposes.

| Label | What happens |
| --- | --- |
| Fact | The earlier writer tries to extract one supported change. |
| Follow-up | The model evaluates the message against earlier pending facts. A new doubt can add another question. A later expression of certainty cannot override a hold or clear an outstanding question. |
| Chat | The message adds no proposed change. |
| Question | Sending the message runs the reader on approved memory. Click the Question label to ask again. A draft alone cannot change the answer. |

Choose one speaker and year for the draft. Use up to twelve messages, each on one line with at most 180 characters and 48 tokens including punctuation. Use up to six statements with a registered person and a supported value or person. See **Names & values**. Avoid competing updates to the same person and field. Edit or remove a message to retry it. Editing a message, adding a turn, changing the source or changing the year clears earlier replies.

Open **Inspect message types and links** to compare predictions, the initial fact decisions, later references and the proposed actions. The scores can be wrong, even when high. The examples were selected during development.

## Control what gets saved

Answer each clarification as the speaker. **Yes** makes that fact eligible for review. **No** and **Not sure** both skip it. A held fact stays out of review. Every eligible change starts unchecked. Check only facts that you want to save. **Cancel** leaves memory unchanged. The conversation locks after a successful write. Start another chat or select a preset to continue.

**XDB log** lists all saved records. A conflicting report from another source stops a read. Use the record number to open **Cell grid** and inspect the travelling pulse and stored value over seven ticks.

**Clear memory** empties this tab and **Reset lab** restores the three starter records. Reloading discards edits. **Export XDB** downloads the raw image. The [Python adapter](../xdb18.py) can reopen it with `apply_file(path)`. Each approved record retains the conversation text in plaintext, including questions, small talk and any skipped claims. A confirmed claim also includes its clarification and reply. Use fictional data.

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

The tests compare the packed HTML with the source and run both entry points with network access blocked. They exercise automatic classification, overlapping references, multiple follow-ups, mid-chat questions, selective approval, stale replies, historical reads, conflicts, grid replay, XDB reopening, clearing, resetting and narrow displays. Chromium also checks the exported file.
