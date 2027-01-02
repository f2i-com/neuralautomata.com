# Independent English identity tests

These two synthetic sets are held out for evaluation. Only the story, its visible chapter prefix and the questions belong in the reader's input. Keep the IDs, family labels, categories, actions, answer values and proof sentences out of prompts and retrieval. Reset conversation state between stories. A family is a matched group, so use whole families as the unit for sampling or splitting.

| File | Families | Stories | Questions |
| --- | ---: | ---: | ---: |
| panel.json | 20 | 80 | 320 |
| stress.json | 8 | 32 | 128 |

Each UTF-8 JSON array contains objects with `id`, `family`, `text` and `turns`. Four story variants per family share the same four ordered questions, limits and categories. Every question position has at least two different gold outcomes across the variants. Treat each variant as a separate fictional world.

## Reading and scoring

- `limit` includes chapters 1 through that number. Chapter headings and paragraphs are separated by blank lines. Later facts cannot support an earlier answer or introduce earlier ambiguity.
- `ANSWER` requires exactly one supported value. Use the full personal name without a title, or the city as written. The story supplies all relevant facts. Visits, work, borrowed property and reversed relationships do not by themselves establish residence, ownership or the requested relationship.
- `CLARIFY` means the person named by the question matches multiple visible people. Do not select by recency, gender assumptions or which candidate has a convenient answer.
- `UNKNOWN` means the visible text lacks proof. Both non-answer actions have empty `values` and `quotes` arrays.
- A subject pronoun in the story refers to the unique local antecedent. A conversational personal pronoun refers to the immediately preceding, uniquely supported person answer at the same chapter limit. No gold answer should be supplied to the reader during evaluation.
- `quotes` lists complete visible sentences in story order, including necessary links and story antecedents. A conversational follow-up takes the previous person's identity as given and cites the evidence for the new fact. Compare evidence as a set of exact sentence strings.
- `category` describes the main reading challenge. Allowed labels are `full`, `nickname`, `title`, `pronoun`, `ambiguous`, `cutoff` and `chain`. Matched variants share that label even when evidence availability or ambiguity changes.

Run `python validate.py` with Python 3.9 or newer. The standard-library checker validates structure, matched variants, counts, visibility, exact sentence boundaries, answer strings, pronoun evidence and the SHA-256 manifest. It cannot establish semantic entailment or the minimality of evidence by itself. The manifest covers the four named files with their original LF line endings.
