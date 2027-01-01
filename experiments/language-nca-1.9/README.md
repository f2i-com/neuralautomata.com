# Language NCA 1.9

**Can the writer tell which part of a sentence is uncertain?** The speaker can be sure of a city while forgetting a street. Language NCA 1.9 learned to distinguish those cases in controlled tests. Unfamiliar phrasing still causes mistakes in both directions. Saved reports need human review.

[Open the offline lab](viewer/Language%20NCA%201.9.html) · [Lab guide](viewer/README.md) · [Method](METHOD.md) · [Reproduce](REPRODUCE.md) · [XDB](XDB.md)

![The 1.9 writer holds an uncertain report about Sydney and retains the stored route from Lance to Alice to Perth.](viewer/preview.png)

## Try the contrast

The lab starts with Lance trusting Alice, who lives in Perth. The question on the right uses both records.

* **City in doubt** tries “Alice lives in Sydney, as far as I know.” The 1.8 writer proposed Sydney. Version 1.9 leaves Perth in memory.
* **Street in doubt** tries “I forget the street, but Alice lives in Sydney.” The writer proposes Sydney. A separate check highlights “street”. Review the previous value, then approve the change. The latest answer becomes Sydney. The 2017 answer stays Perth.
* **Official record** and **Weak source** test how an attribution changes the proposal. The model can interpret wording. It cannot verify a document or establish whether someone is reliable.
* **More examples → Blocked write** shows an overconfident prediction that the second check catches. The underlying model output remains visible.

The offline page uses a private SoftN XDB instance. Your examples stay in the tab unless exported. Use fictional records. The [reviewed Python chat](REPRODUCE.md) can reopen a saved history.

## Two experiments

**1. The main writer generalised better, with more unwanted proposals.** An independent AI agent wrote 72 sets of four statements. We excluded one set because of an exact wording match. The [71 remaining sets](OVERLAP.md) were tested in eight worlds each. Every world had two reports to accept and two to withhold. Correct proposals require the exact operation, source, subject, field and value.

| On unfamiliar wording | 1.8 | 1.9 writer | 1.9 with extra check¹ |
|---|---:|---:|---:|
| Clear facts written correctly | 208/568 | 240/568 | 232/568 |
| Definite facts with uncertainty about a side detail | 0/568 | 336/568 | 192/568 |
| **Total correct writes** | **208/1,136** | **576/1,136** | **424/1,136** |
| Unwanted changes when the fact was uncertain | 0/568 | 64/568 | 16/568 |
| Unwanted changes from unverified sources | 24/568 | 16/568 | 0/568 |
| All four decisions correct in the same history | 0/568 | 112/568 | 72/568 |

¹ The extra check was developed **after** seeing these errors. The last column is a replay. The original 1.9 results and checkpoints remain frozen.

The writer made all 80 unwanted proposals under the “Side detail” label. We trained a second network to locate the detail in the actual text. When the writer proposes a change under this label, the lab requires a span of supporting words before allowing review. It still mistook “swatches” and “When” for evidence in two main-study phrasings. The check can also withhold correct reports.

**2. A fresh test measured that cost.** A second independent AI agent created 48 sets using simple core facts and varied qualifications. We removed four sets with exact overlap, leaving 44 sets with four substitutions each. Every tested set contained one definite fact with a side qualification, one uncertain claim and one unverified report.

| Fresh simple-fact test | 1.8 | 1.9 writer | 1.9 with extra check |
|---|---:|---:|---:|
| Correct writes | 0/176 | 115/176 | 56/176 |
| Unwanted proposals | 8/352 | 4/352 | 0/352 |
| All three decisions correct | 0/176 | 115/176 | 56/176 |

The check blocked four mistakes and 59 valid writes. The four mistakes were substitutions of one wording. The result cannot establish a zero error rate. The lab uses the more conservative decision and explicit review. The [second study](results/detail19.json) includes every decision and proposed evidence span.

## What the model learned

On [controlled pairs](eval/controls19.py) containing the same words in different positions, 1.9 correctly handled both sides in 384/384 cases. Version 1.8 declined both versions. The new writer also handled 384/384 matched verified versus unverified descriptions. These controls reuse familiar vocabulary. The unfamiliar results above show where those skills break down.

On the [earlier development tests](REGRESSION.md), the 1.9 writer recovered every previously missed occupation and trust example. The harder set improved from 5/24 to 21/24 complete pairs. Two familiar city and colour phrasings regressed. On fresh wording, occupation writes rose from 24/176 to 104/176 and trust writes from 24/192 to 104/192, before the extra check.

The 1.7 reader selected the correct two-step plan and date on all 2,272 primary questions. Only 112/568 histories yielded all four correct answer paths with the main writer. Wrong or missing records still limit recall. The next useful experiment is to learn which words a qualification modifies, with explicit labels for the claim, the incidental detail and the connection between them. A highlighted word alone can be misleading.

[First panel](challenge19/panel.json) · [First results](results/score19.json) · [Answer traces](results/traces19.jsonl.gz) · [Second panel](audit19/panel.json) · [Storage checks](tests/test_writer19.py)
