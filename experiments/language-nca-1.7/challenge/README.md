# Language NCA 1.7 challenge panel

This English evaluation set was written independently of the model, training data and implementation. Keep it separate from training and parameter selection. The questions describe a fictional world. Resolve the answer from the world used for evaluation.

## Reading the panel

Each object in `panel.json` contains a group label (`id`), a starting person (`start`), an ordered path (`fields`), four prompts, a calendar year (`year`) and an administrative number (`identifier`). Every step follows an outgoing field. The last field supplies the answer and counts toward depth. The field `colour` means favourite colour.

| Prompt | Snapshot for every step | Administrative number |
| --- | --- | --- |
| `now` | Current | Absent |
| `numbered` | Current | Present |
| `past` | As of the stated year | Absent |
| `both` | As of the stated year | Present |

The administrative number has no effect on the correct answer. Use the same world for all four prompts of a group. Compare each prediction with the answer for its snapshot. Reporting the cases where the answer changes over time separately makes it easier to detect a model that always returns the current answer.

## Coverage

- 64 groups with distinct starting names and 256 prompts. Each depth from one through four has 16 groups.
- Each of the three intermediate fields occurs 32 times. The final fields city, job, colour and trusts each occur 11 times. Helps and follows each occur 10 times.
- The historical questions cover every year from 1980 through 2023. All 64 identifiers are distinct and 44 fall inside that same range. In each group the identifier differs from the query year.
- In `both`, the year comes first in 32 prompts and the identifier comes first in 32.
- The longest prompt contains 48 tokens when counting each run of letters, run of digits and individual punctuation mark as a token.
