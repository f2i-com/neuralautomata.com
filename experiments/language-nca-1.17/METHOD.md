# Language NCA 1.17 method

## What the model learns

The [training generator](stance/generator.py) samples utterances about an objection or a request, alongside unrelated dialogue. Matched examples share a sentence frame. Additional examples switch the objects in contrasting clauses. Third-party reports and negation are included. The model sees the reply without the memory address, saved value or field.

An early pilot classified “I withdraw my request” as unrelated. The 1.16 bank of ordinary refusals contained the same sentence as the positive withdrawal generator. We removed the conflicting noise before the blind evaluation. [Training](stance/train.py) now rejects contradictory labels for identical token sequences. The two short development phrases are intentionally practised during training.

Each of the three independent seeds uses 67,584 examples, five epochs and a batch size of 192. The network has 147,335 trainable parameters. It hashes each word and its character trigrams into 4,096 embedding slots. Two local context layers and max pooling feed two softmax outputs trained jointly using cross-entropy. One predicts objection, request or other. The other predicts a bare withdrawal, an affirmative instruction, a refusal or blocked speech. The model scores are uncalibrated. The application uses seed 11. Seeds 23 and 47 test sensitivity to training.

## What the controller supplies

[Python](stance/writer.py) and [JavaScript](viewer/stance/decision.js) share exported weights, thresholds and wording checks. The existing 1.16 writer first interprets ordinary statements. The 1.17 controller then looks for language about a withdrawal and a single typed pair of values associated with a current record from the selected speaker. It rejects ambiguous bindings, future records and a requested destination already saved. A repeated description of the same option uses the latest literal evidence.

For a supported reply the object score must reach 0.72. Third-party and uncertainty checks can block a proposal. A retracted request cancels the change. A retracted objection can lead to clarification. Advancing directly to review also requires an affirmative model prediction scoring at least 0.70 and a wording cue for proceeding. The distinction between an open decision and approval is a policy choice. The neural network does not select storage addresses independently or learn the entire policy.

A clarification can receive yes, no or unsure. The terminal and viewer present an independent approval step before appending to [XDB](XDB.md). Applications route ordinary lookups outside a pending clarification. The low-level decoder scores the last reply in the supplied transcript. Use the interactive clients for a continuing conversation. Replacing several records at once and arbitrary long-range coreference are outside this test.

## Experimental design

The [first panel](challenge117/README.md) was independently authored. Its hash, the scoring code and model inputs were fixed [before scoring](stance/locked.json). Six fields occur as targets with a second unrelated fact about the same person. Each case contains eight alternatives, including the paired replies to an identical opening, two different explicit change-of-mind histories, third-party reports and denial. The internal variant named “refuse” means withdrawing an objection without a decision. This requires ASK. “adopt” and “reverse” require REVIEW. All five remaining variants must return no claims. A correct proposal must match mode, status, previous event, speaker, person, field and value.

The four registry assignments repeat each wording. On the first panel, seeds 11, 23 and 47 scored 1,028, 1,032 and 1,032 of 1,152. The opening alone scored 636 and the reply alone 694. Always proposing nothing would score 720. Removing all words that differ within a minimal pair makes both classifier inputs identical. Because the head also has an “other” label, this control can score below half.

The [scorer](stance/score.py) imports 288 approved records into a temporary XDB image and reopens it. For each case it simulates three clarification outcomes and assumes final approval of eligible proposals, including direct REVIEW. These are stress tests of possible actions. History and the unrelated record are checked separately for each trial. [Browser parity](stance/parity.cjs) checks the full Python and JavaScript reports, event evidence, offsets and XDB replay. Python checks current and past values with the exact historical reader to isolate writer behaviour. The viewer still uses the existing cellular reader.

We checked whole normalised messages against all three new training streams and separately scored groups without matches. The [second panel](contrast117/README.md) was collected after the first test. Its [fixed evaluation](eval/contrast117.py) uses the same proposed Perth-to-Sydney change and the same learned weights for all 192 follow-ups. The reply text alone is new. Seeds 11, 23 and 47 scored 156, 160 and 159. The test has 32 groups of six and uses one speaker and field, so its result is conditional on that particular setup. Exact-match audits cannot rule out shared constructions, common words or exposure during earlier experiments.

The historical experiments and checkpoints are included to run the controls. [The older review study](review_study/README.md) describes 1.16.
