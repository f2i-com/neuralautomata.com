# Independent English reading sets

These are synthetic, hand-authored evaluation items. The author received a task description and an output schema, with no access to prior examples, training material, model code, or model predictions during construction. The sets share an author and a task definition. They do not establish general English comprehension.

| File | Families | Passages | Turns | ANSWER | UNKNOWN |
| --- | ---: | ---: | ---: | ---: | ---: |
| panel.json | 24 | 96 | 384 | 300 | 84 |
| stress.json | 8 | 32 | 128 | 99 | 29 |

Each family has four variants with identical questions in the same order. All four answer sequences differ, and every question has at least two different outcomes across its variants. Variants may differ in several facts. Treat each passage as a fresh context. Questions add no facts. Keep families together when analyzing variation. Report the stress set separately. It includes explicit departures from mention order, deeper reports, partial changes of mind, overhearing, secondhand beliefs, reversed roles and similar names.

## Reading conventions

- Give all supported names as an unordered set. Missing support yields UNKNOWN with empty values and sentence lists. A missing fact is never treated as a denial.
- Only direct narration establishes that help actually occurred. A statement inside a report stays within that report. Follow the indicated speaker's account where the question asks for it.
- Count directly narrated speech in mention order unless the passage gives an explicit chronology. Quoted or reported speech within it does not count as a separate event for overall order.
- A named addressee hears the message. Explicit listeners and overhearers hear it too. Overhearing does not make someone an addressee. Saying something by itself supplies no listener.
- Only explicit belief or acceptance counts as belief. Only explicit doubt or rejection counts as doubt. Use the most recent stated stance for the same person and claim. A change about one helper leaves other claims alone. Someone else's report of a stance does not establish it.
- Evidence uses one-based sentence numbers. Each answered turn gives a minimal supporting selection for the requested names, including relevant timing cues. Repeated support may have more than one valid selection. The selected evidence does not enumerate everything that must be read to rule out other answers.

## Integrity

Run `python -B validate.py` to check structure, question alignment, distinct variants, name occurrences, evidence bounds, counts and the file digests in `SHA256SUMS`. The checks do not judge English meaning. The manifest covers the exact UTF-8 bytes with LF line endings. Preserve those bytes when transferring the files. Keep the evaluation items and labels out of training and tuning.
