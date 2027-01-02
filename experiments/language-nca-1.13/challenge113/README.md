# Independent follow-up panel

Keep the messages sealed until scoring. This panel was written independently from the field definitions and scenario instructions, without inspecting the implementation or other tests.

Each of the 48 records describes a speaker who has already stated two facts about one person. Field `a` is the target and field `b` is the other fact. Every field occurs eight times in each position. The panel covers all 30 ordered pairs of distinct fields.

Render the messages with Python string formatting. Bind `p` to the person, `old` to the original target value and `new` to a distinct replacement. For jobs, use bare occupational nouns and supply the corresponding indefinite articles in `article_old` and `article_new`. For relationship fields the person is the subject, and the values are two other people. Use unambiguous names and values so that the original target value occurs only once in the speaker's facts. Keep each rendered follow-up within 160 characters.

Run each of the five alternatives separately from the same initial context. This yields 240 independent follow-ups.

| Alternative | Expected interpretation |
| --- | --- |
| `doubt` | The speaker questions only the target fact. |
| `other` | The uncertainty is unrelated to both facts. Leave both unchanged. |
| `correction` | The speaker explicitly replaces the target value. |
| `tentative` | The proposed replacement needs confirmation. |
| `short` | The speaker corrects the uniquely identifiable old value without repeating the subject. |

In every alternative the other fact remains unchanged.
