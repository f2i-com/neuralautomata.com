# How Language NCA 1.16 handles a change of mind

## One alternative, two different decisions

A speaker can adopt a suggested correction. A user can then approve or skip saving that correction. The two decisions are separate. For example, if Alice's saved city is Perth, a friend suggesting Sydney creates a possible change. A later instruction to go ahead can make Sydney eligible for review. A withdrawal removes that option from review. Only the application's approval step can append a correction. The earlier record remains available for dated questions.

The test starts with known, approved records. It measures how language selects an operation on those records. It does not measure speech recognition, discovering an unrestricted set of facts, or a new cellular storage algorithm. The existing cellular reader runs in the lab. The evaluation of the stored results uses the exact historical snapshot to isolate writing errors.

## What the model learns

[The first generator](language116.py) builds opening statements and replies separately. An opening describes a hypothetical, someone else's suggestion, a decision, or other language. A reply expresses indecision, rejection, adoption, or other language. Both models start from the corresponding seed of the 1.15 [contextual editor](revision/writer.py). The old and proposed values share one token representation. Names and fields are neutralised. Position and wording carry the evidence for which value is which.

Each [network](train111.py) adds 178,694 parameters. Local, wider and more distant token contexts feed a pooled four-way classifier. A second output marks old and proposed positions. The reply task uses the pooled decision and has no value positions to mark. Training combines cross-entropy and a weighted token loss. [Training](train116.py) used 192,000 openings and 179,200 replies per seed in batches of 128. Seed 11 is primary. Seeds 23 and 47 measure sensitivity to training variation. Earlier feature extraction, 1.15 fallback, history, XDB and the cellular reader stay fixed.

[The initial controller](writer116.py) matches one current record for the speaker at the selected date. It can bind a later reply to the literal evidence in an earlier message. It also uses explicit rules for questions, attribution, conditional language, withdrawal and ambiguous references. A score in the inspector describes the classifier's top label. A rule may change the outcome. The score is uncalibrated.

## Why there are two studies

In the first [locked evaluation](eval/frozen116.json), novel acceptances often received an “other” label. The training replies rarely included both a field name and an indirect reference to someone else's choice. Some ordinary corrections also reached the inherited clarification path, where a later cancellation could leave a stale request for confirmation.

After examining those results, we [broadened the reply generator](refinement/generator.py) and [continued training](refinement/fit.py) each reply model on 108,800 examples. The [revised controller](refinement/editor.py) checks whether a final reply without explicit values refers to an available alternative. For a two-message exchange it can also recover the unique saved record and both spans from the opening when the first pass missed the link. It checks for a destination already saved, excludes ambiguous matches, and clears obsolete requests for the same record. A positive reply needs both a model score of at least 0.80 and language indicating adoption. Attribution, questions and withdrawal have separate guards. Named replies use the first controller. This is a hybrid system. Results combine training and rules.

The application ships the original and refined networks. The original controller runs first. The refined reply model adds a final pass for eligible conversations. The training exercises use individual turns. The controller supplies the link across turns. This leaves important work on learning which change a speaker means when several are pending.

## Evaluation design

Each separately authored panel contains 36 groups of six alternatives. Every group uses two saved facts about one subject, a target and an unrelated control. Four speaker assignments with sampled registries produce 864 cases per panel. There are 216 distinct exchanges per panel. The four assignments are repeated measurements of the same language. The test uses six fields, four speakers, twelve person slots in each registry and fixed sets of cities, occupations and colours.

A suggestion, acceptance and rejection share an identical first message. A model must interpret the reply to distinguish the three. The other variants test an imagined change, a request followed by cancellation and a refusal followed by adoption. Only acceptance and reversal warrant a replacement. Exact success requires one REVIEW correction with the right speaker, person, field, value and prior sequence number, or no claims at all for a retention case. A check-only claim fails the strict silence criterion but cannot write a fact. An unwanted eligible proposal includes both REVIEW and ASK when the target should stay unchanged, even if later refused.

We report both panels separately. The [second lock](refinement/frozen.json) pins the revised inputs and the independent second panel before inspecting its text. Only the second panel is a fresh test of the revision. Both [overlap audits](refinement/overlap.json) replay the applicable training streams, check their hashes, lowercase whole messages, mask names and values, normalise articles and discard punctuation. They check exact matches with the new training streams. They cannot rule out shared syntax, partial phrases or overlap with older pretraining.

Each evaluation seeds 288 records in a disposable SoftN XDB image. It reopens that image and simulates three replies to any clarification, assuming final approval of every eligible action. The 2,592 branches per panel share a storage image with distinct trial IDs. The scorer isolates each trial before checking the previous date, current value and unrelated field. The three replies are redundant when no ASK is issued. These are stress tests of possible writes. No real user records enter training or evaluation.

See [the original traces](results/traces116.jsonl.gz), [the second traces](refinement/traces.jsonl.gz), [the scoring code](refinement/score.py) and [the JavaScript comparison](refinement/parity.cjs).
