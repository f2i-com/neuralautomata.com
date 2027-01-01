# Language NCA 1.11

**Can a later message tell the model which earlier fact needs checking?**

> Alice lives in Sydney.<br>
> Dana works as an artist.<br>
> Thanks for waiting.<br>
> The city is right, but I’m not sure about the job.

The writer asks **“Can you confirm that Dana works as an artist?”** Alice’s move stays available for review. Reverse the last message to “The job is right, but I’m not sure about the city” and it asks about Alice instead.

[Open the standalone lab](viewer/Language%20NCA%201.11.html) · [Lab guide](viewer/README.md) · [Terminal chat](CHAT.md) · [Method](METHOD.md) · [Reproduce](REPRODUCE.md)

![The pending conversation and the model’s questions beside a two-step read of existing memory.](viewer/preview.png)

## Try it

Open the downloaded HTML file locally. In **By topic**, answer **Not sure** for Dana. Choose **Review changes**, tick Alice’s move and select **Write to XDB**. The answer to “Where does the person Lance trusts live?” changes from Perth to Sydney. Dana’s job remains unknown. Select **2017** to see Perth again.

Compare **By name** and **By order**. Reverse the earlier messages. “The first fact” should now refer to a different fact, while a person’s name should still identify the same person.

The lab keeps two to six proposed facts in a draft. The user marks one later message as a follow-up. The model learns which earlier facts that message qualifies. **Only a separate approval changes stored memory.** An unanswered question stops review. No and Not sure both skip the corresponding update. This experiment covers pending claims. It does not reopen facts approved in an earlier session.

## Independent test

We kept the earlier statements fixed and varied the follow-up. In each set the speaker doubts the first fact, the second, both or neither. Both decisions and their proposed operations must be right for a conversation to count.

| Same 768 conversations | 1.10 | 1.11 |
| --- | ---: | ---: |
| Both facts handled correctly | 144 (18.8%) | **576 (75.0%)** |
| Correctly asked about a doubtful fact | 384 / 768 | **664 / 768** |
| Unnecessary questions | 392 | **136** |
| Doubtful claims sent directly to review | 188 | **56** |
| Both versions correct when doubt moved to the other fact | 0 / 192 | **116 / 192** |

The comparison includes a change in how the input is presented. Version 1.10 receives the two facts and follow-up joined together, with small talk removed. It can reject the input when the follow-up mentions additional names or values. Version 1.11 keeps the earlier proposals separate. On the 576 conversations where **both** versions recovered both operations, 1.10 got both decisions right in 144 and 1.11 in 448. That subset was examined after scoring.

An independent AI agent wrote 48 sets of follow-ups. Each was used with four source and name assignments. The 768 conversations reuse wording. Only 22 of the 48 sets were completely right in every variant and assignment. No complete normalized test follow-up appeared in the three synthetic training streams. The facts, fields and much of the vocabulary are familiar. This is a controlled evaluation.

| How the speaker referred to an earlier fact | Exact conversations / 192 | Successful switches / 48 |
| --- | ---: | ---: |
| Topic or field | 148 | 28 |
| Person | 152 | 36 |
| Position in the conversation | 136 | 28 |
| Value or relationship object | 140 | 24 |

## What changed since 1.10

We repeated the [previous failure cases](https://github.com/f2i-com/neuralautomata.com/tree/7da7baca83cf510dccdfd15c4596db163c34d1d1/experiments/language-nca-1.10). A pair counts only if the correct question follows the change of target in **both** directions.

| Familiar wording | 1.10 | 1.11 |
| --- | ---: | ---: |
| Doubt about the first or second fact | 120 / 120 | 120 / 120 |
| Uncertain about the first but certain of the second, then reversed | 0 / 120 | 120 / 120 |
| Uncertain about one named field but certain of another | 0 / 120 | 120 / 120 |
| One named field is uncertain and the other confirmed | 0 / 120 | 120 / 120 |

These checks influenced development. The independent panel gives a better estimate for unfamiliar language. In a separate fixed-wording test, a model trained with two or three pending facts handled all 384 four-fact and all 384 six-fact conversations correctly. It scores each fact separately and uses explicit position features. This is a test of more pending facts, distinct from multi-hop memory retrieval.

## What still goes wrong

- **Shared subjects.** After “Ada lives in Perth” and “Ada likes red”, the model asked about both when told “I am unsure about Ada’s colour.” It should ask only about the colour.
- **Indirect doubt.** “Don't put too much faith in what I said about the person being followed” sent both claims to review. The model missed the warning.
- **Mixed clues.** A rule meant to catch new facts rejected 16 valid conversations outright. The classifier withheld 32 more claims. Every hold counts as an error on this panel.
- **Uncertainty after review.** The model can miss doubt, and the database cannot judge truth. In a simulation that accepted every eligible proposal, answering every question **Not sure** still let 56 unwanted facts through. Keep human approval enabled.

The next useful test is to repeat the same people and fields across claims, then ask about “Ada’s colour” or “the person Bea helps”. A model needs to combine those clues and ask which fact was meant if several still fit.

## Scope and data

The speaker, year and role of the later message are supplied explicitly. There are six supported fields. Small talk without registered names or values is filtered before the model scores the follow-up. Removing that chatter changed none of the 768 decisions at the conversation level. This is a property of the input filter. Open-ended conversation and automatic recognition of follow-ups remain untested.

Use fictional data. Each approved XDB action retains the speaker’s full draft in plaintext, including nearby skipped details. The [chat](CHAT.md) supports separate pending conversations per speaker. The browser works with one draft at a time.

[Scores](results/score111.json) · [Errors and examples](results/errors111.json) · [Longer conversations](results/probes111.json) · [Training overlap](results/overlap111.json) · [Recorded traces](results/traces111.jsonl.gz) · [XDB](XDB.md)
