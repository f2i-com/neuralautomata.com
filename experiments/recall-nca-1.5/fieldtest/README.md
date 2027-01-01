# Handwritten English dialogue check

**The revised system answered 179 of 180 core questions and 75 of 120 harder ones.** The harder dialogues expose a major gap. In the paraphrase dialogue, the system missed all 30 answers across five seeds. For example, it failed to store “Ismaël earns a living as a pilot.” A later, correctly parsed question therefore still had no answer.

The [ten dialogues](conversations.txt) contain 129 turns, 60 questions and 113 distinct sentences after case and apostrophe normalisation. They were authored separately from the synthetic generator, split into core and stretch cases, then frozen by hash before running the models. The runner checks that none of these complete sentences occur in the generated training or validation examples. Familiar word patterns can still repeat. Every dialogue starts with a fresh grid and uses three to eight speakers. The same dialogues run on seeds 1–5. These counts are paired observations, with repeated wording and shared histories.

Core cases use explicit names, ordinary corrections and retractions, similar spellings, Unicode and disagreement. In the eight-speaker example, seven sources agree and one dissents. This still counts as conflict. The single core error was a rejected update in seed 4, “Axel: Świat now trusts Béa.”

## Before and after the parser changes

| Case | First pass | Revised |
| --- | ---: | ---: |
| Six core dialogues | 179/180 | 179/180 |
| Negation and uncertainty | 30/30 | 30/30 |
| Unfamiliar paraphrases | 0/30 | 0/30 |
| Scope of tentative claims | 26/30 | 30/30 |
| Pronouns and abbreviated corrections | 0/30 | 15/30 |

The initial run identified two seeds that stored “If Célia helps Jo” as a confirmed report. A third unintended write came from “Make that red for Orla”, misread as Orla helping someone called Make. The revised parser adds conditional and value checks and limits pronoun resolution to a single allocated person. No weights were retrained. The revised scores measure a change made after seeing these cases. Generalisation to fresh conversations remains open.

| Stretch cases only | First pass | Revised |
| --- | ---: | ---: |
| Correct answers | 56/120 | 75/120 |
| Questions rejected | 17/120 | 10/120 |
| Questions answered incorrectly | 47/120 | 35/120 |
| Intended changes parsed correctly | 45/80 | 50/80 |
| Intended changes rejected | 34/80 | 30/80 |
| Intended changes misread and stored | 1/80 | 0/80 |
| Distractors rejected | 50/60 | 60/60 |
| Distractors that changed stored evidence | 2/60 | 0/60 |

All 60 revised stretch distractors were rejected. This explains the strong retention on these cases. Rejection can also leave an outdated answer in memory. After “She's relocated to Sydney” was rejected, the grid continued to answer Perth.

## Scoring and replay

Each line has an annotation before the vertical bar. Only the sentence after it enters the model. The annotations mark a statement (+), retraction (−), question (?) or non-claim (~). A separate scorer reconstructs each speaker's latest active report from the annotations, even when the model rejected a turn. Matching is insensitive to case and apostrophe style. An unanswered question counts as a miss. A perfect dialogue requires every scored answer to match.

To detect an unintended write, the runner compares the reader's source and object evidence before and after each turn on disposable copies advanced seven quiet ticks. It flags a changed matrix on a misparsed turn. This does not detect an attempted overwrite with identical contents. The original session retains every live query. These tests do not measure unrestricted conversation.

From the 1.5 directory with Python and NumPy, run both passes using the same checkpoints.

~~~sh
python -B fieldtest/run.py --first
python -B fieldtest/run.py
~~~

Use `--out DIR` to save a separate replay. The original [parser snapshot](first_recall.py) is kept for the first run. See the [first scores](first_scores.csv), [first turns](first_raw.csv), [revised scores](scores.csv) and [revised turns](raw.csv). Each run also writes source and weight hashes with line endings normalised to LF.
