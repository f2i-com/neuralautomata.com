# Independent English recall panel for Language NCA 1.4

I wrote these requests from the supplied task description without consulting source code, previous panels, or model outputs. The files contain reference labels for evaluation. I did not run a model or train on these requests.

## What the labels mean

Both files contain JSON arrays. Each request has an opaque `id`, a `start` name, and a `question`. Each question contains its starting name exactly once. Both files use the same twelve names. The IDs were assigned after shuffling the two sets together.

In `panel.json`, read `fields` from left to right, starting at the named person. Each intermediate step selects the person that the current person trusts, follows, or helps. A passive construction can describe that same outgoing step. The final step selects a person or returns the current person's city of residence, job, or favourite colour. Depth counts this final step. In multi-sentence requests, numbered contacts count steps from the starting name, even if a path revisits a person.

The `category` label compares the written order of the intermediate relationship verbs with the order needed to traverse the path. Exclude the terminal lookup wherever it appears in the question. A different sequence earns `reorder`. Swapping two occurrences of the same relation by itself leaves the sequence unchanged. All remaining cases have the label `other`.

| Depth | Requests | Reorder | Other |
| ---: | ---: | ---: | ---: |
| 1 | 12 | 0 | 12 |
| 2 | 12 | 0 | 12 |
| 3 | 12 | 9 | 3 |
| 4 | 12 | 8 | 4 |
| 5 | 12 | 9 | 3 |
| 6 | 12 | 9 | 3 |
| Total | 72 | 35 | 37 |

Each depth includes every terminal field twice. Each available intermediate position uses each relationship four times per depth. Every name appears once per depth and once with each terminal field across the panel.

In `unsupported.json`, the expected response is to decline the requested lookup. The `reason` value identifies the unsupported operation. There are six requests each for history, negation, explanation, prediction, missing attributes, missing relationships, comparison, and quantification. Every name occurs four times. Some requests start with a valid path or use familiar relationship words. The complete request determines the label. Direct inverse lookups are supported and do not qualify as negatives by themselves.

## Checks and limitations

I checked the JSON structure, unique IDs and wording, name occurrences, path vocabulary, field and depth balance, and reason counts. I also compared the written field order against each path after removing the terminal lookup. Wording and reference paths received a manual review. Mechanical checks cannot establish how every reader will resolve pronouns.

The panel tests short written requests in a small, fixed vocabulary. It includes both British and American spellings. Reordered prompts often use nested passive clauses. Depth also tends to increase sentence count and reliance on pronouns, so differences by depth or category may reflect more than one factor. Independence here describes how the prompts were written. No overlap check against training text or earlier panels was performed.

Keep the reference labels out of model input. Evaluate path recovery separately from answer accuracy, since distinct paths may reach the same person or return the same value.
