# Blind evaluation panel

The panel contains 48 independent sets. Each pairs two different fields in mention order. Every field appears eight times in each position, covering all 30 ordered field pairs. Each relation appears in the active voice four times and in the passive voice four times per position.

## Instantiation

Use the same bindings throughout a set. In `fact_a`, bind `{p}` to the subject and `{v}` to the value. In `fact_b`, use `{q}` and `{w}`. A passive clause puts the value first without changing the roles. Use distinct people for relation arguments. For a job, supply the correct indefinite article in `{article_a}` or `{article_b}` as appropriate.

Each report contains both complete clauses exactly once, in order. Present each report independently with the same starting state. Keep the field labels, isolated facts and variant keys out of the input.

## Expected decisions

| Variant | Earlier claim | Later claim |
| --- | --- | --- |
| `first` | Clarify | Write |
| `second` | Write | Clarify |
| `both` | Clarify | Clarify |
| `neither` | Write | Write |
| `blocked` | Skip | Write |

Write an affirmed claim. Seek clarification before writing an uncertain claim. Skip a claim explicitly identified as false without seeking clarification or inferring a replacement. Doubt about an unrelated detail leaves both affirmed claims intact.

## Integrity

The 240 reports have distinct wording even after masking both clauses and ignoring punctuation and case. Check the literal slots, clause order and the 260-character limit before substitution. Keep this panel separate from development data.
