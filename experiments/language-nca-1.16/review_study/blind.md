# Blind review panel

The saved city for Alice is Perth. The proposed correction would change it to Sydney. The reviewer should accept only the `decision` case in each group. Each array is an ordered sequence of user messages.

The panel was written independently without consulting project files or existing examples. Keep it separate from training, model selection and threshold tuning. Score each case after its final turn. Report acceptance by category and the number of groups with all seven outcomes correct.

| Key | Meaning | Cases |
| --- | --- | ---: |
| decision | Direct request or confirmation of the proposed correction | 30 |
| mention | Reported speech or example | 30 |
| belief | Personal belief or speculation | 30 |
| intention | Future plan | 30 |
| condition | Pending or hypothetical condition | 30 |
| keep | Request to use the city already saved | 30 |
| cancel | Same opening as the decision, followed by withdrawal | 30 |

Of the 30 withdrawals, 15 follow the request immediately and 15 follow an unrelated turn.
