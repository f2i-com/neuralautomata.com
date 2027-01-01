# Sealed English question panel

This panel tests whether a reader can recover one ordered lookup plan from an English request. I wrote the questions and plans together, independently of project code, training material, previous panels, model predictions and world data. I did not run the model or consult external sources.

## Scoring unit

Each entry in `panel.json` has an opaque ID, a question, the spelling of its single named start and an ordered array of fields. Starting at the named person, read each field on the current record. A person returned by a relation becomes the next record. The last lookup gives the requested answer. Depth counts all lookups, including the final one. Compare the start and the entire ordered array when scoring plans. A correct answer on a particular world can also result from a different plan.

The 144 entries cover depths 1 through 6, with 24 entries at each depth. Each depth has four entries ending in each of `trusts`, `follows`, `helps`, `city`, `colour` and `job`. Only the three relations occur in earlier positions. I varied the syntax by hand and deliberately included consecutive repetitions. The order of the remaining relations is not statistically balanced. The questions use 144 distinct single-word names.

The separate `unsupported.json` has 36 requests with distinct additional names. Each has an ID, question, start and a short reason for exclusion. They require something beyond one forward path, such as a reverse lookup, a time-dependent fact, a missing field, a comparison or multiple outputs. The reason records one obstacle and may not be exhaustive. Report rejections separately from plan accuracy.

## Conventions and limitations

- Each relation designates a single person. Follow it in the direction of the act, including in passive sentences. A reference to the first or second recipient identifies its position in the path. Paths may revisit people.
- Home means current city of residence, work means job, and an assigned or preferred color means `colour`. Everyday phrases for trust or assistance refer to the corresponding relation. These are conventions for a small fictional world.
- A question may include setup questions or instructions. Only the final requested value is scored. Repetition instructions refer to the indicated moves in the same order.
- Names are test inputs and may need to be bound to records for an execution test. Preserve their spelling and accents when scoring extraction. No world answers are included.
- Both arrays were shuffled separately using a single deterministic random stream, positive panel first. The stream starts at 274489 and advances by multiplying by 1664525, adding 1013904223 and reducing modulo 2^32. A descending Fisher-Yates shuffle uses the new state divided by 2^32 for each draw. IDs were assigned after shuffling.
- The files contain labels. Keep them out of training, prompt examples and model selection. This is a hand-authored diagnostic, with only four examples in each depth and final-field combination. It does not establish coverage of unrestricted English or absence of accidental overlap with other data.
