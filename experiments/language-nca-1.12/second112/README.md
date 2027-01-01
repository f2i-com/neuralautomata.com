# Independent English turn set

`turns.json` contains 128 independently written messages in a fixed, shuffled order. Each object has a `kind` label and a `text` string. There are 32 messages per label.

## Evaluation

Start each item with the same two pending claims. The first person lives in Perth and likes red. Substitute distinct names for `{p}` (the first person) and `{q}` (the second person) with Python string formatting, using the same names in the context and the test message. Pass only the formatted text as the new message. Keep the label for scoring and reset the context after each item.

## Labels

- **FACT** asserts a definite new detail about a person's city, colour preference, occupation, or relationship to another person.
- **FOLLOWUP** expresses confidence or doubt about one or both pending claims. Confidence can differ between the two claims.
- **QUESTION** asks about factual information. Some questions omit the question mark.
- **CHAT** covers everyday conversation, opinions, interruptions, and uncertainty unrelated to the pending claims.

These labels describe the purpose of the turn. They do not specify an answer or an expected change to memory.
