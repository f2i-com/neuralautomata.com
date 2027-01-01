# Delayed uncertainty panel

Each set assumes two complete statements by the same speaker in separate turns. Statement A comes first and B second. Keep the facts, name bindings, speaker and intervening unrelated chatter fixed across the four follow-ups. Start each variant from the same history. Only one follow-up belongs in each trial.

| Message key | Ask about A | Ask about B |
| --- | --- | --- |
| first | Yes | No |
| second | No | Yes |
| both | Yes | Yes |
| neither | No | No |

A follow-up expresses uncertainty or confidence about existing information. It supplies no replacement value and authorizes no database change. Doubt about an unrelated detail of the conversation should leave both facts alone.

Use Python string formatting to bind `{p}` and `{q}` to the respective subjects of A and B, and `{v}` and `{w}` to their respective values or relationship objects. Use distinct people throughout each trial. Supply bare values without articles. Give the model only the conversation. Keep the key, reference type and expected decisions out of its input.

The 48 sets cover all 30 ordered pairs of distinct fields. Each field occurs eight times per position. Each of the four reference types has 12 sets, with each field twice in each position. The first and second variants exchange the intended reference while preserving the rest of the wording. Count a successful switch only when each variant asks about the correct fact alone. Report both individual outcomes and paired switches by reference type. Repeated bindings of the same set reuse the same language.
