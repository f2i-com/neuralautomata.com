# Language NCA 1.17 | What did the speaker withdraw?

[Open the offline lab](viewer/Language%20NCA%201.17.html) · [Terminal chat](CHAT.md) · [Method](METHOD.md) · [Reproduction](REPRODUCE.md) · [XDB](XDB.md)

Alice lives in Perth. A friend suggests changing the record to Sydney. Now change one word in Mia’s reply.

| Mia says | What the lab does |
| --- | --- |
| “I withdraw my objection.” | Asks whether to change the record. Removing an objection leaves the decision open. |
| “I withdraw my request.” | Cancels the proposed change. Perth stays saved. |
| “I withdraw my objection. Go ahead with the change.” | Offers Sydney for review. |
| “My friend withdrew her objection. She says to go ahead.” | Leaves Mia’s record alone. |

![The lab asks whether to change Alice's saved city while Perth remains in memory.](viewer/preview.png)

Try **One word** and **Try request**, then **Go ahead**. The inspector shows which object the model recognised and how it understood the rest of the reply. A yes to a clarification enables review. Saving still requires separate approval. You can ask the reader a question without abandoning an open clarification.

## Results

We measured two different skills. The new classifier identifies what someone withdrew from their reply alone. The application also has to find the earlier fact, interpret the speaker’s authority and choose the correct next step. All figures below use the preselected seed 11.

| First panel | 1.16 | 1.17 |
| --- | ---: | ---: |
| Exact decisions | 766/1,152 | **1,028/1,152** |
| Both sides of the objection/request contrast correct | 0/144 | **104/144** |
| Bare objection withdrawal led to clarification | 0/144 | **104/144** |
| Bare request withdrawal left no proposal | 140/144 | **144/144** |
| Explicit go-ahead, including a reversal, reached review | 76/288 | **212/288** |
| Reported speech left no proposal | 132/144 | **144/144** |
| Denial of withdrawal left no proposal | **142/144** | 136/144 |

The classifier identified the object in **70/72** matched replies. It classified both members correctly in 34/36 pairs. Keeping only the words shared within each pair dropped accuracy to 28/72. Each of the 36 groups was exercised with four speaker and registry assignments. These are repeats of the same language.

The [overlap audit](stance/overlap.json) found 26 exact normalised matches with training. Restricting the comparison to the 22 groups with no matches gave **584/704** correct decisions for 1.17 and 472/704 for 1.16. Eight negated cases across two wordings triggered unnecessary questions. No bare objection withdrawal on the first panel advanced directly to review. All 3,456 simulated clarification branches preserved the unrelated field and earlier history.

## Unfamiliar phrasing

A [second test](contrast117/README.md) held the proposed edit constant and used 192 different follow-ups. None matched the training streams after normalisation. We used the same checkpoints and decision policy.

| Second panel | 1.16 | 1.17 |
| --- | ---: | ---: |
| Exact decisions | 138/192 | **156/192** |
| Both sides of a minimal pair correct | 0/32 | **12/32** |
| Bare request withdrawn | 31/32 | **32/32** |
| Bare objection withdrawn, clarification requested | 0/32 | **12/32** |
| Explicit adoption reached review | 13/32 | **25/32** |
| Denied withdrawal left no proposal | **32/32** | 25/32 |

Here the classifier recognised the object in **52/64** matched replies, getting both sides right in 22/32 pairs. The application handled both sides correctly in 12/32. Recognising the object helps, but deciding what follows remains harder. The system asked nine unnecessary questions, seven after a denial and two after reported speech. One bare withdrawal advanced to review without clarification.

**A useful failure to try** is “I want to undo one thing from earlier, namely my veto of that switch.” The model treated “I want” as authority to change the record. In context the speaker only wants to remove the veto. Check the original words before approving. These experiments do not establish that the system is ready for automatic writes.

## Evidence and next steps

* [First study](stance/score.json) and [complete traces](stance/traces.jsonl.gz) include application controls, masked replies, alternative seeds, XDB reopening and simulated answers.
* [Second study](contrast117/report.json) and [individual replies](contrast117/traces.json) separate the classifier’s output from the final action.
* [Earlier panels](results/continuity117.json) include 804/864 on the later 1.16 panel, up from 788/864, and all 36 punctuation checks. The older 1.15 scores stayed at 808/864 and 723/864.

The next question is whether a model can identify the scope of a denial and the action that a speaker actually authorises. One useful contrast is “I authorise lifting the veto” versus “I authorise making the change.” The vocabulary, single-change binding and 1.7 cellular reader remain constrained. This study measures writing decisions and provides no comparison of cellular and conventional storage performance.
