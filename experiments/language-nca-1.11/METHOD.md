# Language NCA 1.11 method and controls

## What the model receives

The caller identifies a single speaker, a shared effective year or no date, two to twelve earlier messages and one later qualification. Each earlier fact needs a complete subject and value in a separate turn. The registry supports up to twelve single-token names, four sources and [six fields](lnca/tokens.py). Trust, help and following are directed relationships. City, colour and job each have four possible values.

The [terminal chat](chat111.py) keeps a separate pending list per speaker and asks for clear initial assertions. The [browser](viewer/README.md) edits a single draft. The form or command supplies the message role. No model chooses when the user has finished speaking. No data is retrieved from a previous session to infer the target of the later qualification.

[Writer111](writer111.py) skips earlier small talk with no registered arguments. For each remaining turn the frozen [1.10 writer](writer110.py) proposes one operation with literal spans. The buffer needs two to six operations. It rejects duplicate addresses, malformed arguments, question marks, retractions, certain quoted forms and some follow-ups resembling new facts. A later message cannot supply a new operation. Checks for unsupported input are incomplete.

## Learned link to an earlier claim

For each earlier operation in turn, the model encodes the same later message with features for that candidate. It does not see the gold status or test category.

- The inherited frozen decoder from the 1M family provides 192 features, with another 256 from character spelling. Names and values are replaced by reserved slots for the lexical encoder.
- Six indicators distinguish ordinary tokens, this subject, this value, other registered arguments, this ordinal position and other positions. A small [dictionary](train111.py) maps ordinal terms to indices. Six more indicators give the candidate field. The model learns which expressions refer to that field and which surrounding words imply doubt.
- A projection from 460 to 80 features feeds three shared contextual layers with 96, 80 and 64 outputs. Their offsets are 0 and ±1, ±2, ±3, then 0 and ±3, ±6, then 0 and ±5, ±10. Two token outputs mark words referring to the candidate and words expressing its status. Maximum pooling at each layer feeds a 96-unit hidden layer and four logits for clear, doubtful, ambiguous and blocked.
- The lab highlights the span enclosing tokens with a score of at least 0.50 for each label. The markings are predictions. The independent panel has no gold token boundaries.
- A held initial claim or a predicted block stays out of review. An ambiguous prediction asks for confirmation. An initially clear claim can go straight to review only with a clear score of at least 0.85. Other eligible claims require clarification. Scores are uncalibrated. The question uses a fixed template filled from the proposed operation.

The new network has **178,694 trainable parameters**. Each of seeds 11, 23 and 47 processes 1,750 batches of 128 focused claims. The [synthetic generator](dialogue111.py) samples two or three statements with distinct fields and names. It varies certainty, targets, order, acknowledgements, denials and unrelated details. The three streams contained 100,917, 100,922 and 100,885 follow-ups respectively. The last follow-up may provide only part of a batch.

The training loss adds four-way cross-entropy and 1.3 times a binary token loss over non-padding positions. Positive qualifier and reference weights are 2.5 and 3. AdamW uses weight decay 0.012, gradient norm clipping at 1, lexical feature dropout 0.05 and a cosine learning rate from 0.0017 to 0.00008. Seed 11 is the prespecified model. The original reader, cellular propagation and SoftN XDB implementation are unchanged.

## Independent test

The [protocol](eval/protocol111.json), [panel](challenge111/README.md), models, writer code and main scoring logic were [frozen](eval/frozen111.json) before opening the independent prompts. An agent prepared 48 sets covering all 30 ordered pairs of distinct fields and four types of reference. Each set uses the same two earlier assertions with four later messages. Each source block changes the name mapping, values and number of unrelated turns together. Counts within a set are correlated.

The [audit](eval/overlap111.py) replays each logged stream through the last training example and checks a digest of the original token sequences. After case folding, removing punctuation and normalizing names and values to a common marker, the 192 panel messages give 168 distinct patterns. None matched a whole training follow-up in 302,724 draws. This leaves considerable overlap in phrases and underlying fact types.

The [scorer](eval/score111.py) measures both actions before asking any questions. Each must have the required status and exact operation including source, subject, field, direction and value. Rejected inputs count as two holds. Only a correctly targeted ASK earns a hit on a doubtful statement. A switch requires both the first-only and second-only versions to be entirely right for the same source and facts.

| Condition | Both right / 768 | Successful switches / 192 | Targeted / 768 | Extra questions | Doubt sent to review |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1.11, seed 11 | 576 | 116 | 664 | 136 | 56 |
| Seed 23 | 556 | 112 | 624 | 104 | 68 |
| Seed 47 | 588 | 128 | 652 | 120 | 76 |
| 1.10, facts and follow-up joined | 144 | 0 | 384 | 392 | 188 |
| Mask the focus features | 336 | 0 | 428 | 140 | 320 |
| Remove the small talk | 576 | 116 | 664 | 136 | 56 |
| Ignore the later message | 192 | 0 | 0 | 0 | 768 |
| Always ask both | 192 | 0 | 752 | 768 | 0 |
| Exchange the final decisions | 332 | 4 | 428 | 372 | 324 |

The mask sets non-padding indicators to ordinary and the field to a single constant. This deliberately deprives the deployed model of candidate information at inference. The last three controls reuse the current candidate list, including failures to propose either fact. The joined 1.10 comparison omits chatter to fit its input size. Its format expects four registered arguments. A later reference to a name or value can violate that condition.

| Intended treatment | ASK | REVIEW | HOLD or rejected |
| --- | ---: | ---: | ---: |
| Doubtful | 664 | 56 | 48 |
| Affirmed | 136 | 616 | 16 |

The prompt was entirely correct in 132 of 192 first-only trials, 120 second-only trials, 172 both and 152 neither. The [secondary breakdown](results/errors111.json) shows 32 unavailable operations from 16 rejected conversations and 32 more held by the classifier. There were no incorrect nonempty operations in this controlled test. Questions were needed in 664 of 800 cases (83.0%). The switch score of 116 / 192 shows the remaining difficulty when only the reference changes.

## From decision to XDB

The [evaluation](eval/score111.py) simulates separate trials with No, Unsure and Yes replies to every question. Each trial accepts every proposal eligible for final review. This deliberately tests the consequences of an inattentive reviewer. The actual chat and lab require a separate explicit approval for each change.

A temporary SoftN XDB image stores 2,816 events tagged by trial. The evaluator reopens the image and compares the complete event sequence including literal spans, transcript, source, date and operation. Each trial is replayed separately on the cellular grid. The 2017 snapshots are empty before the 2018 events. Both questions use the inherited reader. The correct address was selected in all 1,536 queries per condition.

| Uniform reply | Events | Unwanted events | Correct answers / 1,536 | Both correct / 768 |
| --- | ---: | ---: | ---: | ---: |
| No | 672 | 56 | 1,328 | 600 |
| Unsure | 672 | 56 | 1,328 | 600 |
| Yes | 1,472 | 0 | 1,472 | 720 |

Negative and unsure replies skip only the corresponding questions. The 56 unwanted proposals went directly to review. A yes can rescue an unnecessary question about a true fact. The panel has no denied facts and assumes doubtful facts become affirmed on confirmation. The separate XDB check measures how accurately the database preserves accepted actions.

## Separate controls

[Known cases and longer buffers](eval/probes111.py) rerun the previous templates and test new bindings at lengths two, three, four and six. At each length, 48 generated lists use four reference types in original and reversed order, with four fixed chatter turns. For a position reference the target stays at the same index. For a field, person or value the target follows the fact. All 192 paired checks at each length passed. The wording is fixed and fields and people are distinct. Only two- and three-fact lists were used during training.

A separate set of twelve examples includes overlapping people, initial holds and an unrelated detail. The model asked unnecessary questions for “Ada’s colour” when Ada was mentioned twice and “who Bea helps” when Bea filled different roles. These controls aid diagnosis. They do not estimate accuracy in natural conversation.
