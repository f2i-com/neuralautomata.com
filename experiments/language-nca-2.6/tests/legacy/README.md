# Earlier passage reader checks

From the Language NCA 2.6 directory, run `node tests/legacy/check.cjs --verify`. No extra packages are needed. Tested with Node 24.19.0.

| Development set | Passages | 2.5 correct turns | 2.6 correct turns | Changed outputs |
| --- | ---: | ---: | ---: | ---: |
| dev23 | 32 | 38/38 | 38/38 | 0 |
| dev24 | 16 | 29/29 | 29/29 | 0 |
| trust | 17 | 26/26 | 26/26 | 0 |

These three synthetic sets come from the user-supplied Language NCA 2.6 kit. Each JSON fixture preserves the corresponding `legacy/<set>/cases.json` file. They are known development examples. They may overlap, so keep scores separate. These checks cover the passage reader. They do not evaluate Book Mode or chat.

Each runtime starts in its own Node process. The runner sends only passage and question text to the reader. A new passage resets the reader, and turns within a passage stay in order. A pass requires the expected action, the full set of answer values, every required sentence and no other sentences except explicitly permitted citations. The comparison also checks the generated reply text. Every passage passed all its turns on both readers.

The 2.5 and 2.6 event readers already send current trust questions back to the graph if the timeline has no relevant nonconditional record. The kit's proposed patch targets an earlier reader. No patch was applied.

With the sibling 2.5 experiment installed, the command recomputes both readers and checks the 2.5 rows against `reference25.json`. A standalone 2.6 package uses the saved 2.5 rows. Each reference row holds the action, sorted unique values, sorted unique sentence numbers and reply text in fixture order. The suite order is dev23, dev24, trust. To recreate that file from the sibling 2.5 release, run `node tests/legacy/check.cjs --record25`.
