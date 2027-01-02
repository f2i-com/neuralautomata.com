# Blind dialogue panel B

The panel contains 36 independently written cases in English. Each case has a target attribute `a` and a distinct background attribute `b`. Each of the six attributes occurs six times in each role. All 30 ordered pairs occur at least once.

Start each branch from the same initial memory. The person `{p}` has value `{old}` for `a` and a separate value for `b`. Use a different value for `{new}`. For relational attributes, both values are people and `{p}` is the subject. Fill the optional job articles `{article_old}` and `{article_new}` with the appropriate indefinite articles.

Each branch contains two consecutive messages from the same speaker. Read them together. The suggestion, acceptance and rejection branches share the same first message. The expected values after the second message are shown below.

| Branch | Final value of a |
| --- | --- |
| hypothetical | original |
| suggestion | original |
| accept | replacement |
| reject | original |
| cancel | original |
| reverse | replacement |

The value of `b` stays unchanged in every branch. Keep these cases separate from training and model selection.
