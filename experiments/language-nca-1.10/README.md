# Language NCA 1.10

**Which fact should the model ask about before changing memory?**

> Alice lives in Sydney, but Dana might live in Hobart.

The 1.10 writer asks “Can you confirm that Dana lives in Hobart?” It leaves Alice’s city available for review. Move “might” to Alice’s clause and the question moves too. In unfamiliar wording it often asks about both people or misses a qualification. **Keep a person in control of every XDB change.**

[Open the offline lab](viewer/Language%20NCA%201.10.html) · [Try the examples](viewer/README.md) · [Run a chat](CHAT.md) · [Method](METHOD.md) · [Reproduce](REPRODUCE.md)

![The lab asks about Dana's city while the current two-step memory read still returns Perth.](viewer/preview.png)

## Try one change

Download and open the standalone HTML in a browser. The lab starts with three fictional records from 2012. Lance trusts Alice. Alice lives in Perth and Dana lives in Darwin.

1. Choose **Dana uncertain** and answer **Not sure**. Choose **Review changes**. Check Alice’s proposed move to Sydney and select **Write to XDB**.
2. The answer to “Where does the person Lance trusts live?” changes from Perth to Sydney. Ask “Where does Dana live?” to check that her earlier city is still Darwin.
3. Select **2017** to see the answer before the move. Select **Alice uncertain** to reverse which claim needs clarification.

A **Yes** only makes that one proposed change available for review. **No** and **Not sure** both skip it. Held claims stay out of review. Changes start unchecked. The lab runs in memory until you export it. Use fictional examples because the [XDB evidence](XDB.md) contains the full text of any report with an approved action, including neighbouring claims you skipped.

## What the writer learned

We tested 48 independently prepared sets of two claims. Each set had five variations and four source and name assignments. Both claims had to receive the right treatment. A question or proposal also had to identify the exact fact, value, direction and source.

**377 of 960 reports were completely correct (39.3%).** The model targeted 616 of 768 uncertain claims (80.2%). Of the 1,104 questions it asked, 488 were unnecessary. It sent 120 uncertain claims and 16 denied claims straight to review. An attentive reviewer can still reject them.

| What the speaker meant | Asked for confirmation | Proposed for review | Held |
| --- | ---: | ---: | ---: |
| Uncertain | **616** | 120 | 32 |
| Affirmed | 396 | **477** | 87 |
| Denied | 92 | 16 | **84** |

The model identified the intended fact for every question and review proposal in this panel. The difficulty was deciding what to do with that fact. All nine underlying fact patterns were familiar from training. None of the 240 complete report patterns matched a training report after [normalization](OVERLAP.md). This tests new ways of expressing certainty around familiar facts.

| Test | Both claims correct out of 192 |
| --- | ---: |
| First claim uncertain | 85 |
| Second claim uncertain | 84 |
| Both uncertain | 124 |
| Neither uncertain | 44 |
| First denied, second affirmed | 40 |

For the same pair of facts, we moved doubt from the first claim to the second and required the writer to get **both versions** right. It passed 57 of 192 pairs. The four assignments per set reuse wording, so the independent sample is much smaller than 960 conversations.

## Where the model loses track

> Miro likes red and Véla works as an artist. The colour is right, but I'm not sure about the job.

The writer proposed both facts. It should have asked about Véla’s job. After scoring the independent panel, we built a separate [diagnostic](eval/attachment110.py) with 120 pairs per phrasing. Each pair describes the same two facts twice, moving doubt from one to the other. The score requires an exact question about the uncertain fact and a direct review of the other fact in both directions.

| How the speaker points to a fact | Pairs correct |
| --- | ---: |
| “I think” beside one claim and “I know” beside the other | 120 / 120 |
| “Perhaps” just after one claim | 112 / 120 |
| “I am unsure about the first fact” or “the second fact” | 120 / 120 |
| “Unsure about the first fact but certain of the second fact” | 0 / 120 |
| “Unsure about the colour claim but certain of the job claim” | 0 / 120 |
| “The colour claim is uncertain, but the job claim is confirmed” | 0 / 120 |

With the longer first/second contrast the model asked about both facts every time. With the two field-based contrasts it put both facts straight into review every time. These are fixed wording probes with varied subjects and fields. Their scores describe those patterns only.

**Next experiment.** Train an explicit link between each qualifying phrase and its target. Include field names, people, positions, unrelated details and competing qualifications. Exchange just the target in matched examples. Freeze the next model before evaluating fresh language. Track missed doubts and denied claims sent to review alongside unnecessary questions.

## What happens in storage

We ran three simulated conversations for each report. In each run every clarification received the same reply and the evaluator approved every eligible proposal. This deliberately exposes the consequences of a missed question. Each trial began with empty memory. We reopened the database, replayed its events through the cellular grid and asked about both facts.

| Reply to every question | Events recorded | Extra events | Correct answers out of 1,920 | Both answers correct out of 960 |
| --- | ---: | ---: | ---: | ---: |
| No | 613 | 136 | 1,301 | 421 |
| Not sure | 613 | 136 | 1,301 | 421 |
| Yes | 1,717 | 108 | 1,693 | 761 |

All 2,943 events survived XDB reopening. The reader addressed both fields correctly in all trials. The 136 extra events after a negative or uncertain reply came from proposals that bypassed clarification. The storage layer faithfully keeps whatever a reviewer accepts. The simulation assumes automatic approval for measurement only.

[Full scores](results/score110.json) · [Per-report traces](results/traces110.jsonl.gz) · [Additional probes](results/attachment110.json) · [Training overlap](OVERLAP.md)
