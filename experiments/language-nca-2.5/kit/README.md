# Development checks and long-passage replay

The local scripts use Node 24 built-ins. The three development sets and the paragraph annotations came from the supplied Language NCA 2.5 kit, SHA-256 `0b238ecec88f477b98e738c3eea704a7aab7801233d49ef461d38055249fac1b`. Only test data was retained. No original ZIP, kit scripts or external packages are needed to run these checks.

## Results

Each cell counts answers with the expected action, complete set of values and supporting evidence.

| Known questions | 2.3 Routed | 2.4 main | 2.5 Paths | 2.5 main |
| --- | ---: | ---: | ---: | ---: |
| Earlier cases, 38 turns | 34 | 38 | 38 | 38 |
| Actors and time, 29 turns | 17 | 29 | 29 | 29 |
| Trust, 26 turns | 16 | 16 | 16 | 26 |
| Alice, 5 planted turns | 5 | 5 | 5 | 5 |
| Pride and Prejudice, 5 planted turns | 4 | 4 | 3 | 5 |

These are exposed development tests. The last two rows use the ordinary passage reader on augmented texts. They measure retrieval and citation of inserted facts. The scores provide no estimate of comprehension of unmodified prose.

## Run the checks

Run from the Language NCA 2.5 folder.

```sh
node kit/replay.cjs --verify
node --test kit/guards.cjs
```

The [development transcript](replay.json) records each question, expected answer, returned values, one-based source sentences, spans and proof outcome. A correct proof contains every required citation and no citation outside the required and optional sets. Each runtime runs in an isolated worker. The reader receives passage and question text only. For each earlier reader, `vs` reports gains and losses moving to 2.5 main. Each control replays when its runtime is present. In a standalone package with no sibling 2.3 or 2.4 tree, verification reuses those archived control predictions and rechecks their scores. Omitting `--verify` rebuilds the transcript in the full source tree.

For the long-passage checks save the exact raw editions of [Alice's Adventures in Wonderland](https://raw.githubusercontent.com/GITenberg/Alice-s-Adventures-in-Wonderland_11/master/11.txt) and [Pride and Prejudice](https://raw.githubusercontent.com/GITenberg/Pride-and-Prejudice_1342/master/1342-0.txt) as `kit/runs/alice.txt` and `kit/runs/austen.txt`. The local novels are excluded from version control and the package.

```sh
node kit/books.cjs
node kit/replay.cjs --markers --verify
```

To regenerate `kit/markers.json` in the full source tree, run `node kit/replay.cjs --markers` with the same two local files. The transcript contains no novel body text.

The [edition checker](books.cjs) normalizes the chapter text, checks both hashes and verifies the 38 paragraph anchors for the 16 human-review questions. The 18 additional exploratory questions in `natural` have no answer key. Neither question group contributes to the [marker transcript](markers.json). Each marker proof requires the exact zero-based, half-open UTF-16 sentence spans, including both citations for the two-step question.

## What changed

A hypothetical trust event could divert a current question away from a direct graph fact. [The main event reader](events.js) consults the graph when no current trust event was selected, no year was requested and no matching participant has a nonconditional timeline event. This also covers inverse questions. The graph still decides which facts can support an answer.

On the longer novel, an attribution without an identified speaker or listener could create a person with an empty name. That name matched unrelated questions. The main build and Node runtime now skip that turn after protecting the scope of the reported sentence. The [additional checks](guards.cjs) isolate this failure, withdrawals and conditional distractors. They do not contribute to the reported counts.
