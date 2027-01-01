# English recall challenge

Use these two fixed sets to assess how a system interprets an English request about one named person. Keep both sets out of training, prompt examples and model selection. Once scores or individual errors have informed changes, report further results as reuse of this challenge.

## Files

The two UTF-8 JSON arrays use stable string IDs. Each record contains one starting name and a question in which that name appears exactly once. The names are placeholders for people in an evaluation world. If the world uses a different set of names, bind the starting name to an existing person and replace the matching whole word once, preserving any possessive ending. Apply the same binding for the question and reference answer.

In `panel.json`, read `fields` from left to right, starting at `start`. Each intermediate step takes the named person's outgoing `trusts`, `follows` or `helps` link. The final step returns either a person via one of these links or the person's `city`, `job` or favourite `colour`. Depth counts every read, including the last. Passive wording still specifies the source of each outgoing link.

| Depth | Questions | Reorder | Other |
| --- | ---: | ---: | ---: |
| 1 | 24 | 0 | 24 |
| 2 | 24 | 0 | 24 |
| 3 | 24 | 18 | 6 |
| 4 | 24 | 18 | 6 |
| 5 | 24 | 20 | 4 |
| 6 | 24 | 20 | 4 |
| Total | 144 | 76 | 68 |

Each of the six fields ends four questions per depth. A question has category `reorder` only when the order of the intermediate relationship mentions in the English text differs from their execution order. Ignore the terminal request even if it asks for a person. Moving identical relationships past one another leaves their sequence unchanged. References back to an earlier person add no steps.

In `unsupported.json`, each request calls for something beyond a single supported lookup. A suitable response is to abstain. There are 12 requests for each of eight reasons covering past states, negation, explanations, hypothetical or future states, missing attributes, missing relationships, comparison or quantification, and other operations such as spelling or producing multiple answers. Direct incoming relationship lookups alone are supported and do not qualify as grounds for abstention. Some answers could be calculated by a system with extra operations.

## Construction and limits

The wording and paths were written by hand from the schema, without inspecting source code, earlier question sets, generator examples or predictions. Intermediate mentions were annotated separately from the reference path. Name assignment and shuffling were done after drafting, using a seeded Fisher–Yates shuffle. The checked-in files fix the exact samples and order. Checks covered valid fields, depth and terminal balance, surface relationship order, single names, unique questions after replacing each name with a placeholder, and unsupported reason counts.

Use only the question as language input. The other fields are for binding and scoring. Report field sequence accuracy separately from answer accuracy if possible, since different paths can reach the same value. The set covers a limited range of written English. Longer questions reuse clause structures and often rely on singular “they” to refer to the most recently identified person. One author supplied the labels. No independent human agreement study was performed.
