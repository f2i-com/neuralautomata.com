# Book Mode

[Open the offline reader](Language%20NCA%202.5%20Book%20Mode.html) or [inspect the study](study.html). Use Import book to paste text or select a UTF-8 TXT file. The file contents stay in the browser. Check the chapter preview before importing. You can join sections, restore candidates or add boundaries. Choose **Read through** to ask about earlier chapters. Select a citation to open the original text. Notes are local annotations and can be cleared.

## What the reader does

The worker imports paragraphs into a local IndexedDB store indexed by book ID, revision and committed chapter. It keeps the decoded source, exact spans, normalized postings, annotations and checkpoints. The reader rebuilds its visible name and event candidates from that source on demand. It does not persist a complete semantic graph of the novel. Cancelling leaves the last committed chapter. Editing creates a new revision and invalidates older citations. The same browser profile and origin are required for reopening. In temporary mode export or retain your original text separately.

Book search uses BM25 with a reading limit. A normalized token points to its original half-open UTF-16 character interval. The chapter and paragraph shown in the viewer include headings. A guide that counts only prose may use a paragraph number one lower. Check the original offsets when comparing editions.

The combined reader has two routes. Explicit English patterns can connect a limited set of narrative clues, including an engagement followed by marriage and a change in stated opinion. The other route uses the 2.5 passage reader. For a large book it follows name links through a maximum of four expansion rounds and sends at most 48 candidate paragraphs to the graph. A budget overrun can produce an unknown answer. The diagnostic search ranking can supply leads even when no answer is warranted. Search results alone do not authorize an answer or a memory write.

The title and alias index is incomplete. The reader can separate explicit Mr. and Miss references, but multiword names, nicknames, shared surnames and moves relative to other events often fail. Follow-ups use a small amount of state in the current book, revision, reading limit and session. The speaker and belief model is strongest in short, directly worded passages. None of this demonstrates general literary comprehension.

## Evidence and limits

- **Ten synthetic stories.** A separate author wrote 60 questions before model evaluation. They have no independent human adjudication. The combined route got 33/60 with complete evidence, including 24 of 46 answerable turns. It returned positive answers on 29/60 questions. Five positive answers were wrong. It made no positive claims on the ten unknowns but did answer one of four ambiguous questions that needed clarification. No story had all six turns right. See [full results](holdout/full.json).
- **Controls.** The graph alone got 27/60. Searching the final chapter with the combined reader got 23/60. Compared with the graph, the combined reader gained six turns and lost none. Against the last chapter it gained eleven and lost one. All six gains over the graph were explicit causes. The paragraph search arm abstained on every question. It found all requested supporting sentences in the top one, three and five paragraphs on 32, 45 and 45 out of 46 answerable turns. Most stories are only a few paragraphs long. Retrieval does not imply correct interpretation.
- **Scoring correction.** The sealed panel specifies reading the whole story and returning at most one value. The initial runner misread the value limit as a chapter limit and scored 11/60. Its output in holdout/results.json is retained as an invalid diagnostic. The corrected runner full.cjs opens every chapter, keeps the same question order and verifies the frozen reader hashes. Reported results use only the corrected run.
- **Natural questions.** The [novel records](novels.json) keep the 18 exploratory questions separate from 16 visible review prompts. All 16 requested action types match, but these are development examples. Several rules use constructions from these novels, including the tarts verse, the proposal and the later walk. Claim quality still needs independent review. The [ordinary reader comparison](../kit/natural.json) illustrates a failure on the unmodified long novel. It returns Collins for Mr. Darcy's residence. Book Mode instead requires a title-aware link and cites the evidence for Pemberley.
- **Planted markers.** Two augmented public-domain editions provided ten questions. The ordinary main reader and incremental book reader each returned all values and exact citation spans. Resetting to the final chapter retained only Vera’s residence in each edition. The 10/10 scores measure inserted facts.
- **Fiction and privacy.** Imported books do not participate in personal XDB approval. Annotations belong to the book. They do not establish narrated facts. Source text is displayed as text. The novels and personal data are outside the distribution.

## Reproduction

Run from the Language NCA 2.5 directory. The full editions are optional external inputs. Use [these exact editions](../kit/README.md) in kit/runs for the novel checks. The UI preview removes stray bare numbers and false Roman headings when there is a clear numbered chapter series. The lower-level storage API also accepts manually supplied boundaries. The benchmark loader normalizes the pinned editions separately.

```sh
node book/store-test.cjs
node --test book/controls.cjs
node book/full.cjs --verify
python -B book/study.py --verify
node book/evaluate.cjs --novels --verify
node book/scale.cjs
python -B book/test_browser.py --browser chromium
python -B book/test_austen.py kit/runs/austen.txt
```

[Browser records](browser.json) include desktop Chromium, Firefox and WebKit. [The Austen run](austen-browser.json) checked direct import, chapter 34 and 61, the follow-up and exact citation jumps before and after a Chromium reload. The Windows WebKit standalone run used the temporary store. Mobile widths are desktop emulation. There was no physical mobile test.

[Timing data](scale.json) cover 12 configurations, three cold Node processes and 30 warm queries per configuration. On a Ryzen 9 9950X3D, the marked Austen edition imported in a median of about 743 ms. The repeated direct and two-step queries took a median of 9.79 ms warm and 13.55 ms at p95. All 360 warm runs matched. These figures measure in-memory Node dispatch. Browser storage commits and UI latency are outside the timer.

Further work includes evaluation of identity precision and recall with independently labelled mentions, co-reference across speakers and scenes, durable per-claim event provenance, sharper temporal reasoning and matched narrative ablations. The current study does not establish an advantage for learned weights on the book questions.
