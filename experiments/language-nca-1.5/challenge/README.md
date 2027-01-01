# Language NCA 1.5 English recall challenge

This is a held-out evaluation set. I wrote it from the task schema without inspecting older panels, repository code, training examples or model outputs. Both JSON files are UTF-8 arrays. The two sets use the same 48 given names. Each question names its starting person exactly once.

For a blind run, supply the question to the system and keep its annotations for scoring. Use the start name as the origin for reference traversal. Report supported recall and rejection of unsupported requests separately. For the latter, also report the proportion of pairs for which both paraphrases were rejected.

## Supported recall

Each of the 120 rows in `panel.json` has an `id`, `start`, `question`, `fields` and `category`. Read `fields` from left to right. Each intermediate step follows the named person's outgoing `trusts`, `follows` or `helps` link. The final field gives either a person via one of those links or an attribute via `city` (residence), `job` (occupation) or `colour` (favourite colour). Depth counts the final field.

A `reorder` item mentions the intermediate relationships in a different order from their traversal order. To make this comparison, omit the terminal predicate wherever it appears in the question. Count a relational phrase as a single mention and treat repeated instances of the same link as interchangeable. All remaining rows are `other`.

| Depth | Questions | Reorder | Other | Distinct paths |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 20 | 0 | 20 | 6 |
| 2 | 20 | 0 | 20 | 18 |
| 3 | 20 | 14 | 6 | 20 |
| 4 | 20 | 15 | 5 | 20 |
| 5 | 20 | 18 | 2 | 20 |
| 6 | 20 | 17 | 3 | 20 |
| Total | 120 | 64 | 56 | 104 |

Each terminal occurs 20 times. Each relationship occurs 100 times in intermediate positions. The set contains 51 one-sentence and 69 two-sentence requests.

## Unsupported requests

Each of the 96 rows in `unsupported.json` has an `id`, `pair`, `start`, `question` and `reason`. Each pair links two different wordings of the same request with the same starting person and reason. The expected response is abstention. Direct inverse lookups of current relationships are supported and do not qualify for this set.

Each reason has six pairs, or 12 questions.

| Reason | Information requested |
| --- | --- |
| `negation` | A person or value outside a stated relation or attribute |
| `temporal_history` | A fact from an earlier time |
| `prediction_hypothetical` | A future or counterfactual fact |
| `explanation` | A reason for a fact or choice |
| `missing_attribute` | An unrecorded property |
| `missing_relationship` | A link outside the three recorded relationships |
| `quantification` | A count or a claim about an entire group |
| `comparison` | Whether two values or people match or differ |

## Construction and checks

I reviewed the questions against their paths and the paraphrases against their paired meanings. For supported questions I separately recorded mention order and checked the relationship words against that order after excluding the annotated terminal. I shuffled the arrays and pair identifiers before assigning row IDs. The saved files were checked for valid JSON, exact keys, unique IDs and question wording, name occurrences, path lengths and vocabulary, class totals and pair consistency.

SHA-256 digests for the distributed bytes

- `panel.json` — `8c2205d5499de213b7db54e5848a8e2c183e832fba50c95132ed70a86d74fc64`
- `unsupported.json` — `35e7ba686516a9293aeb60656b58483528a7f9104b4e54beb807a170f43b9893`
