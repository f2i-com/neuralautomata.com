# Sealed English evaluation panel

This panel contains 36 independently written cases for evaluating how a speaker's follow-up changes an earlier instruction. No project files or implementation details were consulted during composition. Reserve this panel for evaluation and keep its wording out of training, model selection and prompt tuning.

Each item in `panel.json` has a stable ID and two distinct fields. Field `a` starts at `{old}`. Field `b` is unrelated and should remain unchanged. Each of the six fields occurs six times in each position. Substitute the subject for `{p}` and the two values for `{old}` and `{new}`. For relationships, the subject stays the same and the values name other people.

Choose one opening and one compatible follow-up. The openings are alternatives. The follow-ups have no placeholders.

| Opening | Follow-up | Intended interpretation |
| --- | --- | --- |
| `offer` | None | A proposal leaves the decision open. |
| `objection` | `adopt` | The speaker withdraws opposition and approves the change. |
| `objection` | `refuse` | The speaker withdraws opposition alone. Clarify before changing the value. |
| `objection` | `report` | A third party gives approval. The speaker's objection still stands. |
| `objection` | `negated` | The speaker explicitly maintains the objection. |
| `request` | `cancel` | The speaker withdraws the request and explicitly retains the original value. |
| `request` | `bare_cancel` | The speaker withdraws the request alone. |

To compare the two brief withdrawals, pair each with its corresponding opening. The distinction is what the speaker withdraws.
