# Language NCA 1.2 fresh English recall panel

`fixtures/fresh.json` tests whether the system can identify a starting person and the ordered reads implied by a request. Each item supplies an opaque ID, the question, and two answer fields named `start` and `fields`. A depth counts every read, including the last one.

## How the panel was made

A separate AI author wrote the questions from the task description, field vocabulary, one illustrative question and coverage targets. The author did not inspect implementation files, other prompts, datasets, predictions or external sources. The author wrote each question with its intended sequence, reviewed the wording against the sequence, and revised ambiguous pronouns and repeated instructions before sealing the panel. The same author checked the labels. There was no second human annotation pass.

Each request names one starting person once. Every read before the final one moves from the current person to someone they trust, follow or help. The last read can also ask for the current person's home city, preferred colour or job. Passive constructions still describe the same direction. A repeated instruction starts again from the person just reached.

The author shuffled all items together and assigned independent random IDs. The stored JSON fixes the order and IDs. The SHA-256 digest of the original UTF-8 file with LF line endings is `3a8d13f9fd9d4d7098019f85fa304bc376d64501638c7fc4ddde495166d72bc6`.

## Coverage and checks

| Reads | Questions | Per final field | Per first relationship |
| ---: | ---: | ---: | ---: |
| 1 | 24 | 4 | 4 |
| 2 | 24 | 4 | 8 |
| 3 | 24 | 4 | 8 |
| 4 | 24 | 4 | 8 |
| 5 | 24 | 4 | 8 |
| 6 | 24 | 4 | 8 |

At depth one, each of the three attributes also occurs four times as the only read. The panel contains 144 unique questions, 144 distinct one-word names, 120 distinct field sequences and 504 total reads. There are 44 requests without a question mark. Automated checks covered uniqueness, names, legal field order and the counts above.

## Evaluation and limits

Freeze the system before opening the panel. Supply only the question to the predictor. Compare the returned name and complete ordered field list with the stored answers. Report exact matches overall and by depth, counting missing or invalid outputs as misses. Keep the original file unchanged and record any later tuning against these cases as work on a known evaluation set.

The questions are authored examples. Their mix of phrasing and depth does not estimate ordinary user traffic. Similar wording may recur across items or match prior material by chance. Longer questions often use explicit directions, so accuracy differences across depths may also reflect differences in style. The labels test interpretation of the question. Checking answers from a particular memory requires separate data.
