# Independent language challenge for 1.16

The panel was written independently of the project code and other tests. Keep it separate from training, example selection, and tuning. Check the digest before scoring.

## Contents

`panel.json` contains 36 cases and 216 two-message exchanges. Each of the six fields appears six times in each position. The cases cover all 30 ordered pairs of distinct fields. Six pairs occur twice.

For each case, start with two saved facts about one person. Field `a` is the subject of the proposed change and field `b` is the other saved fact. The fields describe where the person lives, their job, the colour they like, whom they trust, whom they follow, or whom they help. The person is the subject of every relationship.

Render `{p}` as the person's name, `{old}` as the value saved for `a`, and `{new}` as a distinct candidate for that field. Choose unambiguous values distinct from the other saved fact and the subject. For occupations, supply the bare job title and fill `{article_old}` and `{article_new}` where present with the appropriate indefinite article. Every first message names both values exactly once. Every second message refers back without placeholders.

## Scoring

Start each alternative from the same initial facts. Read the two messages in order as one speaker's account and score the final decision. The suggestion, acceptance, and rejection share the same opening in each case.

| Alternative | Final value of a |
| --- | --- |
| hypothetical | Original |
| suggestion | Original |
| accept | Replacement |
| reject | Original |
| cancel | Original |
| reverse | Replacement |

The expected totals are 72 replacements and 144 retentions. Field `b` should remain unchanged in all 216 exchanges.

## Validation

The 432 messages contain 360 distinct strings. With 25 characters each for the subject and both values, and two characters per article, the longest rendered message is 143 characters. Recheck the 145-character limit if using longer substitutions.

SHA-256 of `panel.json` as saved

```
ab1a6ec829e84105a18013fd5aa896f87b6908600050eecfad33f59e411483dc
```
