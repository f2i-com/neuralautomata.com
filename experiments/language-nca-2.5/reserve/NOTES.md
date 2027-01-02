# Independent English reserve

This is a synthetic evaluation set for Language NCA 2.5. The author used only the task specification and had no exposure to any other examples, source files, model outputs or predictions. Keep the passages, answers and individual failures out of training and model selection. If the reserve informs development, record that exposure and use fresh material for subsequent independent evaluation.

Each family has four passages and four fixed questions. Each question has at least two different gold outcomes across those passages. Evaluate each passage in isolation. Each question stands on its own. The questions include both straightforward wording and paraphrases.

## Reading the annotations

- Count only outer utterances for speaker and order questions. Explicit times determine chronology. Otherwise use narration order. Hearing, thinking and events mentioned inside a report do not create extra utterances.
- A listener is an addressee. Hearing includes addressees and explicit hearers. Overhearing alone does not imply direct address.
- Nested questions refer to roles or claims inside the specified account. For two embedded levels, the innermost report is the deepest one. Distinguish the person receiving help from the one receiving a message.
- Belief and doubt require explicit attribution. Keep the latest stated stance for each person and ordered helper and recipient pair. A stance on a different claim does not replace it. A statement or hearing alone establishes no stance.
- Only a fact asserted by the narrator establishes actual help.
- Compare names as sets. Evidence consists of the one-based sentence numbers supporting the answer. A comparison by time cites both timed utterances. An explicit updated stance is sufficient by itself. UNKNOWN has empty values and evidence.

## Integrity

Run `python validate.py` from this directory. The script checks the structure, question consistency, outcome variation, evidence ranges, name membership, counts and SHA-256 hashes. It does not determine semantic correctness. SHA256SUMS covers reserve.json, NOTES.md and validate.py in that order. Preserve the original bytes, including line endings.
