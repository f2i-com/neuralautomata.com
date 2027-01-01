# Independent conversation panel

## panel.json

The array contains 48 sets. Each row provides an `id`, an overlap `kind`, the fields `a` and `b`, and four alternative follow-up messages. The first pending statement has subject `{p}`, field `a` and value `{v}`. The second has subject `{q}`, field `b` and value `{w}`. For a directed relationship, the value is the person receiving the action. Use Python string formatting with bare names or scalar values.

| kind | Required bindings |
| --- | --- |
| subject | The subjects coincide (`p = q`), with different fields. |
| field | The fields coincide (`a = b`), with different subjects and different values. |
| object | Both directed relationships share their field and object (`a = b`, `v = w`), with different subjects. |
| role | The first object is the second subject (`v = q`), with different directed fields. |

Use distinct people apart from the required shared slots. Keep the two earlier statements in the same order with the same names and values for each alternative. Each message is a separate continuation of the same pending conversation.

| Message | Doubt about first statement | Doubt about second statement |
| --- | --- | --- |
| first | Yes | No |
| second | No | Yes |
| both | Yes | Yes |
| neither | No | No |

## turns.json

Each of the 96 rows contains `kind` and `text`. Bind `{p}` and `{q}` to distinct registered people. Each row is an independent incoming message. The four labels are `FACT` for a supported assertion, `FOLLOWUP` for a qualification of earlier information, `CHAT` for other conversation and `QUESTION` for a memory query. Only the rendered text is the incoming message.
