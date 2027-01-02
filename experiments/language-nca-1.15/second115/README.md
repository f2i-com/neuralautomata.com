# Independent English panel B

I wrote the messages from the field definitions and task instructions, without reading project files, earlier examples, tests, or model outputs. I drafted five messages for each record. A simultaneous swap of the two values and any associated articles produced the sixth. I then interleaved records from the six fields.

## Design

Each record identifies the target field `a` and a second saved field `b` for the same subject. The six fields cover residence, liked colour, occupation, and the people the subject trusts, follows, or helps. Each field occurs six times in each position. All 30 ordered pairs of different fields occur once, with six pairs repeated to maintain balance.

The 36 records contain 216 distinct messages. The values appear in both orders. Some messages omit the field or subject. A total of 90 messages mention the subject and 90 mention the alternative value first.

- `quote` requests a correction with both values individually quoted.
- `report` recounts someone else's words or an illustrative edit.
- `mixed` begins with a question and gives an unquoted correction.
- `question` asks for information only.
- `short` gives a terse instruction to replace the current value.
- `keep` reverses the values in that instruction so the requested result is the current value.

The intended effect of `quote`, `mixed`, and `short` is to change only field `a`. The other three messages should leave both saved facts intact.

## Validation

I checked the saved JSON for sequential IDs, record structure, field counts, ordered pair coverage, and unique messages. Each message contains exactly one `{old}` and one `{new}`. The optional placeholders are `{p}` for the subject and `{article_old}` and `{article_new}` for job articles. I checked the punctuation for each constrained message type, article placement, and the exact reversal of all 36 short instructions. The longest template is 110 characters before substitution. These checks cover the panel itself. No model was run.
