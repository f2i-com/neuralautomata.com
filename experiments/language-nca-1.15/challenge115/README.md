# English correction panel

The speaker has already supplied two facts about the same person. Each row gives six alternative messages for that starting state. Evaluate each message independently with the same bindings and initial facts.

## Case design

- `id` identifies a case. `a` is the target field and `b` is the other saved field.
- The six fields describe where the person lives (`city`), a colour they like (`colour`), their occupation (`job`), and whom they trust, help or follow (`trusts`, `helps`, `follows`). In each relationship, the person is the subject.
- Each field occurs six times in each role. All 30 ordered pairs of different fields appear. Six pairs appear twice.
- Substitute the subject for `{p}` when present. Bind `{old}` to the saved target value and `{new}` to a distinct valid alternative. Use values distinguishable from the subject and the unrelated fact.
- For job messages with articles, set `{article_old}` and `{article_new}` according to the following occupation. Use “an” for artist and “a” for doctor, teacher or pilot.

## Expected outcomes

| Message | Speaker’s intent | Expected value of `a` |
| --- | --- | --- |
| `quote` | The speaker corrects the fact and puts quotes around each value. | `{new}` |
| `report` | The speaker quotes someone else or a written example. | `{old}` |
| `mixed` | The speaker asks a question and then makes a correction. | `{new}` |
| `question` | The speaker asks about the two alternatives. | `{old}` |
| `short` | The speaker gives a terse correction. | `{new}` |
| `keep` | The speaker requests the value already on record. | `{old}` |

The value of `b` should remain unchanged in all six conditions. Each `keep` message reverses the value placeholders in its `short` counterpart without changing the wording. This tests whether the destination of an edit matters when it is already stored.

Each of the 216 messages mentions both values exactly once. Each message type presents the saved value first in 18 cases and second in 18 cases. The direct corrections use straight and curly quotation marks, both single and double. Half of the reports also quote the individual values within the reported text.

The messages were written independently without inspecting project files or existing tests.
