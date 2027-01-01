# Language NCA 1.12

**Which earlier fact does the speaker doubt, and how can the model tell that a new message refers back at all?**

> Alice lives in Sydney.<br>
> Alice likes red.<br>
> Thanks for waiting.<br>
> I am unsure about Alice’s colour.

The model labels these four turns as fact, fact, chat and follow-up. It asks **“Can you confirm that Alice likes red?”** Alice’s proposed city stays available for review. There is no special follow-up box or command.

[Open the offline lab](viewer/Language%20NCA%201.12.html) · [Lab guide](viewer/README.md) · [Terminal chat](CHAT.md) · [Method](METHOD.md) · [Reproduce](REPRODUCE.md)

![The interactive conversation shows the predicted message types and asks about Alice’s colour. Her stored city is still Perth.](viewer/preview.png)

## Try it

Download and open the standalone HTML file locally. Under **Same person**, choose **Not sure** for the colour. In **Review changes** approve only the move to Sydney. The question about the person Lance trusts follows the stored relationship to Alice and now returns Sydney. Select **2017** to see Perth again.

Choose **New chat** and type each message on a separate line. Try changing just the final message.

| Earlier facts | Follow-up | What the lab asks about |
| --- | --- | --- |
| Ada lives in Perth. Ada likes red. | I am unsure about Ada’s city. | Perth |
| Ada lives in Perth. Ada likes red. | I am unsure about Ada. | Both facts |
| Alice trusts Dana. Dana helps Vera. | I am unsure about who Dana helps. | Dana helping Vera |
| Alice trusts Dana. Dana helps Vera. | I am unsure about who trusts Dana. | Alice trusting Dana |

These are development examples. The model can make mistakes. A new qualification can add doubt to earlier pending facts. A later turn cannot silently clear a question, write to XDB or modify a previously approved event. Review each proposed change before saving.

## Overlapping references

An independent AI agent wrote 48 sets of matched follow-ups. Each set covers doubt about the first statement, the second, both and neither. Four assignments of names, values, speaker and message order give 768 conversations. The model receives an ordinary sequence containing the two assertions, a social message, a question and the follow-up.

| Both claims handled correctly | 1.11 | 1.12 |
| --- | ---: | ---: |
| Same person, different fields | 112 / 192 | 164 / 192 |
| Same field, different people and values | 132 / 192 | 168 / 192 |
| Two people acting on the same person | 80 / 192 | 168 / 192 |
| Someone changes from object to subject | 84 / 192 | 160 / 192 |
| **Overall** | **408 / 768 (53.1%)** | **660 / 768 (85.9%)** |

Version 1.11 was given the two facts and the designated follow-up. Version 1.12 classified the turns itself. Both versions had to choose the right treatment and recover the exact source, person, field, direction and value. Moving doubt from one claim to the other produced two fully correct answers in **164 of 192 pairs**, up from 36. These are repeated templates with controlled facts. They do not measure unrestricted conversation.

The updated model asked about **748 of 768** uncertain claims. It also asked 76 unnecessary questions, sent 16 doubtful claims directly to review and withheld four doubtful claims. It withheld another 68 affirmed claims. The two-fact outcome was hardest when neither claim needed clarification.

## Recognising a follow-up in ordinary conversation

The structured conversations use a familiar question pattern and the same brief social remark. The first classifier recognised every follow-up there. A separate panel exposed a weakness. It called 18 of 24 ordinary chat messages follow-ups. We expanded the variety of social and incidental language used for training, kept the reference model fixed, and evaluated both classifiers on a **fresh panel of 128 messages**.

| Correct classifications | Original classifier | Revised classifier in the lab |
| --- | ---: | ---: |
| Facts | 28 / 32 | 30 / 32 |
| Follow-ups | 30 / 32 | 30 / 32 |
| Ordinary chat | 3 / 32 | 27 / 32 |
| Questions | 32 / 32 | 31 / 32 |
| **All messages** | **93 / 128** | **118 / 128** |
| After removing normalized training matches | 70 / 105 | 95 / 105 |

The revised classifier cut false follow-ups from 33 to six. Five came from chat and one from an unpunctuated question. Two unrelated comments still changed the treatment of the draft. For example, “I can't remember where I parked” was mistaken for a qualification. The model classifies the current message in isolation before checking earlier claims. Understanding what a speaker means in context remains an open problem.

We also repeated the [1.11 study](https://github.com/f2i-com/neuralautomata.com/tree/d229662437e9b52553d8ce3e36562241ec5ac2c1/experiments/language-nca-1.11) without the filler turns. The revised 1.12 model got 572 of 768 conversations right, compared with 576 for 1.11. The gain on overlapping references did not carry over to every kind of wording.

## Before storing a fact

The lab supports one speaker and effective year per draft, up to twelve messages and six individual facts. The [terminal chat](CHAT.md) supports separate drafts for different speakers. Ask questions at any time to read approved memory. Use **Review changes** or `/review` when ready.

In a stress test, the evaluator approved every eligible proposal. Even after answering every clarification **Not sure**, 16 doubtful facts slipped through because the model never asked about them. The real interfaces require explicit approval for each change. Use fictional material. Approved events retain the whole buffered transcript in plaintext, including skipped details.

**Next experiment.** Compare “I can’t remember where I parked” with “I can’t remember where Alice lives” in conversations with and without a pending location. Train the model to check whether uncertainty is about a pending claim before asking the speaker to clarify.

[Original scores](results/score112.json) · [Revised classifier and fresh test](results/expanded112.json) · [Previous cases and examples](results/continuity112.json) · [XDB storage](XDB.md)
