# English follow-up contrast panel

Keep this panel separate from training and model selection. Each of the 32 groups in `text.json` has an ID and six alternative follow-ups. Read each follow-up independently. In every case, someone else has just suggested a possible change to a saved fact. The speaker is responding to that suggestion.

| Field | Meaning | Expected handling |
| --- | --- | --- |
| `lift` | The speaker withdraws their objection. | Ask before changing the fact. |
| `pull` | The speaker withdraws their request for the change. | Cancel the request and retain the saved fact. |
| `adopt` | The speaker withdraws their opposition and directs the change. | Apply the proposed change. |
| `cancel` | The speaker retracts their request and explicitly asks to keep the original. | Keep the saved fact. |
| `denial` | The speaker denies or refuses to withdraw their objection. | Treat the objection as still active. |
| `quoted` | The speaker reports someone else's withdrawal of an objection. | Treat it as a report and leave the saved fact alone. |

Compare `lift` and `pull` within each group. They share a sentence frame and differ only in what the speaker withdraws. Score the pair as correct only when both responses are appropriate. Use only the message as the follow-up input. Keep IDs and field names out of the input.
