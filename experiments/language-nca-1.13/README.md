# Language NCA 1.13 · Checking and correcting saved facts

[Open the offline lab](viewer/Language%20NCA%201.13.html) · [Lab guide](viewer/README.md) · [Terminal chat](CHAT.md) · [Method](METHOD.md) · [Reproduce](REPRODUCE.md)

Mia said Alice lived in Perth. Later she says “I can't remember where I parked.” Should that make the system doubt Alice's city? What if she says “I can't remember where Alice lives”?

The new model leaves the parking remark alone and asks about Alice's city in the second case. Even if Mia says the report is wrong, the check leaves XDB unchanged. To change the answer she can give an explicit correction and approve the proposed update.

![Reviewing a change to Alice’s city while the answer still shows Perth](viewer/preview.png)

### Try it

In the offline lab, compare **Doubt a fact** with **Unrelated doubt**. Choose **Correct a fact** and review the proposed change from Perth to Sydney. Select the change and write it to XDB. Ask where the person Lance trusts lives. The latest answer changes to Sydney. Select 2017 to recover Perth. Both reports remain in the log.

The browser keeps this experiment in the tab. Export the XDB image before reloading if you want to keep it. The [terminal](CHAT.md) also supports a persistent chat file. Use fictional data. Approved records include their supporting conversation in plaintext.

## What worked

We tested 48 sets of independently written follow-ups. Each set ran with four assignments of names, sources and values. Each trial started with two saved facts from one speaker about the same person. Each row below used the same 192 starting situations.

| Incoming message | Required response | Exact |
| --- | --- | ---: |
| Doubt about a saved fact | Ask about only the correct saved event | 140/192 |
| Unrelated uncertainty | Leave both facts alone without asking | 178/192 |
| Explicit correction | Send the correct change straight to review | 79/192 |
| Tentative replacement | Ask for confirmation of the correct change | 136/192 |
| Short correction with no subject | Identify the earlier event and send the change to review | 48/192 |

**130 of 192 matched pairs** got both doubt decisions right. The model sometimes treated a shared word as evidence of a link. For example, uncertainty about which city hosted a final triggered a check of someone's home city. It also missed “I could have mixed up the cities when I told you where Miro lives.”

**581 of 960 decisions** matched every requirement, including the prior event and whether clarification was appropriate. After excluding three sets with a complete normalized training match, the result was 545/900. Two other training runs scored 589/960 and 577/960 on the full set. The four renderings of each wording are related trials.

### What actually reached XDB

We tested what happens if a reviewer says yes to every clarification and then approves every eligible change. The model unnecessarily asked about 81 explicit corrections. Including those, the right value reached XDB for **160/192 explicit corrections**, **136/192 tentative replacements** and **76/192 short corrections**. Short edits to relationships were particularly difficult. Only 24/96 reached the correct person, compared with 52/96 for cities, colours and jobs combined.

We also simulated no and unsure. Across all 2,880 branches the earlier answers and the other saved field stayed intact. The 626 appended events all had the intended values. Missed updates still left stale answers in memory. The tests used the bundled [SoftN XDB](XDB.md) and directly queried the cellular grid. They did not measure question parsing or establish an advantage over conventional storage.

### A failure outside the main test

When the second value was already correct, “Replace X with Y” generated **96 backward proposals in 192 trials**. The chat and lab now check this construction against the saved and proposed values. The added rule blocked all 96 errors on that same diagnostic. It changed no decisions in the main test. It has yet to be tested on independent wording. A person still needs to review every write.

### Continuity with 1.12

The previous model can handle pending claims. It has no mechanism to identify an earlier XDB event after a draft closes. On the earlier public conversations, the new writer left both draft facts alone on 32/32 unrelated remarks, up from 30/32. It was also more likely to miss a genuine follow-up. Exact operations and review status on the older five-turn test fell from 660/768 to 628/768.

The main limits are a small registered vocabulary, two saved facts per independent trial and an English template generator. The next experiment should test which cues pick out the sender, recipient and replacement in short corrections while preserving sensitivity to pending facts. It should include messages that explicitly reaffirm an existing value.

[Scores](results/score113.json) · [All decisions and replay traces](results/traces113.jsonl.gz) · [Continuity and reversal tests](results/continuity113.json) · [Overlap check](results/overlap113.json)
