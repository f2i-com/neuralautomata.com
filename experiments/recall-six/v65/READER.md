# Recall 6.5 reader and conversational guards

## What changed

The same 15,171-parameter clause encoder runs in 6.4 and 6.5. Its weights, threshold and vocabulary are unchanged. This isolates changes in the reader and the conversational policy from training the writer. All 71 exported reference decisions agreed with JavaScript. The largest score difference was 0.000001244 across 7,229 scores.

An English exclusion rule in 6.4 treated non-ASCII letters as word boundaries. It could detect “no” inside Noël or “a” inside Léa. The 6.5 exclusions use Unicode letters and combining marks as part of the same word. The reader also recognises a wider range of direct location, residence and instrument phrases, distinguishes adverbs from people, and keeps the original UTF-16 offsets. Possessive marks stay outside a name span. In “Jordan lives in Jordan”, the value span now points to the second Jordan.

The canonical lookup still preserves accents. If only José is present, a question about Jose can prompt a clarification. Only a direct reply identifying José authorises the lookup. When both spellings occur, exact identities win. The same principle applies to shared first names. No lookup uses edit distance. The speaker remains distinct from others with the same name. C can see current-chat evidence only. B and D can use approved keys to offer a choice. Every reported saved value still has to come from the grid. The 6.5 workspace uses schema `recall-six-five/1` and cannot silently load 6.4 snapshots.

A topic phrase for a direct request can come from that message or up to three recent user messages retained by the writer. The supported actions, cue tokens and four-mode boundaries remain in place. A celebration with “no questions” can receive an acknowledgement. A draft that ignores a topic or repeats the same listening reply can receive an explicit instruction repair. No assistant statement becomes a factual source. Repairs are short, deterministic English responses, with ordinary hobby examples or a planning suggestion for unfamiliar topics. The user can still inspect the original draft. Diversity checks are local to one chat. Separate conversations can still produce identical replies.

## Replaying the 6.4 parser test

From the website repository root, run the following commands with a fresh output path.

```powershell
$v = 'experiments/recall-six'
node "$v/v65/reader-test.mjs"
python -B "$v/v64/parser/fixtures.py" --out checks/65/reader-replay
node "$v/v65/parser/evaluate.mjs" checks/65/reader-replay
```

The first command exercises the new behavior with diagnostic drafts, then runs the neural parity, identity, memory and event regression checks against 6.5. These are component tests. The writer study measures actual model output separately. The replay uses the original fictional 6.4 splits and file hashes. The evaluator is the earlier scorer with 6.4 as its baseline. Both generations have seen the design of this test. It measures regression, with no claim of fresh generalisation.

| Profile reader | Exact / 1,200 | Attempted | Exact among attempts | Person span F1 | False current claims / 1,719 guards |
|---|---:|---:|---:|---:|---:|
| 6.4 combined | 313 | 366 | 85.5% | 0.405 | 0 |
| 6.5 rules only | 274 | 274 | 100% | 0.372 | 0 |
| 6.5 learned proposals only | 143 | 166 | 86.1% | 0.221 | 0 |
| 6.5 combined | 386 | 404 | 95.5% | 0.485 | 0 |

The combined reader gained 73 exact frames and lost zero on the direct profile cases. It abstained on 796 of 1,200. The unchanged neural encoder alone reproduced 1,661 exact frames across all 3,000 test clauses, including tasks outside the direct profile table. The full test includes 374 repeated normalised texts across splits, with no such overlap in the 1,200 direct cases.

**A post-test correction.** The initial 6.5 replay scored 385 exact profiles. An unpunctuated question, “Which city is home to me”, reached the older inverse-home rewrite. It was offered for human review as a city literally called “Which City”. The review never wrote a fact automatically. The new guard rejects leading interrogatives after greeting or correction prefixes before a clause can become a proposal. `question-test.mjs` covers the review boundary, temporary lookup and positive inverse statements. Repeating the same 3,000 cases changed only row 644, which now resolves to the speaker’s city query. The weights and scorer stayed fixed. These are post-fix replay figures.

**Remaining risks.** Of the 18 attempted direct frames missing exact credit, 15 matched the semantic fields but failed the evaluator’s first-person offset rule in questions with multiple speaker mentions. Three “now calls” statements missed their correction flag. The earlier unpunctuated case belongs to the direct-query set, outside the 1,719 negative controls. Treat the zero in the last column as a result on those controls only. Explicit review remains required before persistence.
