# Independent reading evaluation

These two synthetic English sets were written from the task description without inspecting any model, implementation, prior examples, predictions, or scores. Each family uses the same four questions across four hand-written passages. The variants change relevant facts, roles, timing or wording. Each has a distinct complete answer pattern. The two files share no exact passages or questions.

| File | Families | Passages | Turns | Answerable | Unknown | Multiple values | Multiple evidence sentences |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| panel.json | 24 | 96 | 384 | 264 | 120 | 9 | 16 |
| stress.json | 8 | 32 | 128 | 89 | 39 | 4 | 5 |

Keep the stress set separate from the panel. Freeze the system being evaluated before reading the examples. Pass only the passage and questions to the reader. The remaining fields are for scoring. The files contain plaintext labels. The seal is procedural, with SHA-256 digests for change detection.

## Reading the labels

- Each file contains a JSON array. Each record represents one conversation. Treat the four questions in order, with a fresh context for the next passage.
- `family` identifies a paired group. The final letter of `id` identifies the variant. `category` is the relation targeted by the question.
- `ANSWER` lists the supported one-word names or cities in `values`. Compare values as a set. The order is for readability.
- `sentences` contains one-based supporting sentence numbers in increasing order. Include an antecedent when needed to identify an actor. Questions can refer to the person named in an earlier question.
- `UNKNOWN` has empty values and evidence. It means no requested positive value is supported, including when a candidate was explicitly excluded.
- An offer, a plan, and a completed act require separate evidence. Acceptance alone does not establish completion. A canceled plan can still establish prior intent. A visit need not involve help.
- A completed residential move establishes the current home unless explicitly historical or superseded. A visit, a planned move, an old home, and a distant historical move alone leave the current home unresolved. Explicit time cues take precedence over passage order.
- The small synthetic families deliberately test related distinctions. Report results separately by file. If estimating uncertainty, group by family because neighboring variants and questions are related.

## Verification

Run `python -B validate.py` in this directory. The standard-library script checks record layout, question pairing, distinct answer patterns, file separation, action consistency, references, mention of every answer in the cited sentences, and file hashes against `SHA256SUMS`. These checks do not establish semantic correctness or prove that every citation is the only possible minimal evidence set.
