# Method and limitations

## Two decisions before review

1. [Classify the incoming message](writer112.py). The first network sees the current message alone. It scores FACT, FOLLOWUP, CHAT and QUESTION. A question mark forces the read-only path. The terminal also checks common question openings before accepting a proposed assertion. The classifier scores below use the shared writer without that extra terminal rule.
2. A FACT goes to the frozen [1.10 extractor](writer110.py). It can contribute at most one proposed operation with explicit arguments. A question or ordinary chat contributes no operation. A FOLLOWUP is compared separately with each earlier pending operation. Its interpretation cannot reach a future statement.
3. [Link the reference](train112.py). The second network is initialized from the corresponding [1.11 model](train111.py) and trained on overlapping subjects, fields and relationship arguments. A candidate’s left and right participants have distinct indicators, so “who Bea helps” and “who helps Bea” can produce different readings. Registration, argument matching, field IDs and position terms are supplied by code. The learned layers combine these features with the words and their context.
4. The four outputs for an earlier fact are clear, doubtful, ambiguous and blocked. A block or block score of at least 0.50 withholds the fact. An eligible fact needs a clear score of at least 0.85 to proceed without clarification. The remaining cases trigger a question. A new message cannot promote a held or unconfirmed claim. A template asks the speaker to confirm the exact proposed operation. Ambiguity can result in several individual questions.
5. [Review](CHAT.md) is separate from inference. A positive reply only makes its own proposal eligible. Negative and uncertain replies skip it. The reviewer selects the changes to save. The interfaces append approved events to [SoftN XDB](XDB.md). The existing historical reader and cellular rule are unchanged.

Both networks use 192 features from the frozen decoder, 256 character features, six token markers and six field indicators. The classifier uses neutral marker and constant field inputs. The reference model marks matching subjects, objects, other registered arguments and ordinal references. Each network has 178,694 parameters. A projection to 80 dimensions feeds contextual layers of widths 96, 80 and 64 with the same offsets as 1.11. Max pooling and a 96-unit hidden layer produce the class scores. Two auxiliary outputs mark the qualifying words and reference tokens for the second network. Highlights enclose tokens scoring at least 0.50. Scores are uncalibrated.

## Training

All fits use batches of 128, AdamW, feature dropout 0.05, weight decay 0.012, gradient norm clipping at 1 and a cosine schedule ending at 0.00008. We retained seed 11 for the app and repeated the training with 23 and 47.

| Fit per seed | Steps | Examples | Starting learning rate |
| --- | ---: | ---: | ---: |
| Original classifier | 750 | 96,000 messages | 0.0017 |
| Reference model | 1,750 | 224,000 focused claims | 0.00085 |
| Expanded classifier | 1,100 | 140,800 messages | 0.0017 |

The original [training generator](dialogue112.py) varies names, values, positions, fields, relationship direction, certainty, contrasts and shared participants. The reference model trains on two or three pending claims. It uses cross-entropy plus 1.3 times a token loss with positive weights of 2.5 for qualifier tokens and 3 for reference tokens. Both classifiers train on four-way cross-entropy.

The second classifier was trained from scratch after inspecting errors on the first test. Its [expanded stream](routing/expand.py) draws 55% from the original distribution and adds varied activities, social interruptions, incidental mentions, assertions, clarifications and questions. It has more training steps. The comparison measures the combined change in data and training budget. The original 1.12 models and evaluation remain available.

## Study 1 · Overlapping references

The [first panel](challenge112/README.md) was written by an independent AI agent. We froze the [protocol](eval/protocol112.json), code, panel and trained parameters before looking at the results. Each conversation has two complete positive assertions from one source, an unrelated remark, one question and one qualification. The qualification appears after both assertions and can be followed by further messages. Each set has four variants for first-only doubt, second-only doubt, doubt about both or doubt about neither. Four blocks vary speaker, name bindings, values and turn order together. The 768 conversations share 48 sets of language.

The primary score requires the exact ordered operations and the correct disposition for both. A switch requires a correct pair of answers when the speaker moves doubt from one fact to the other. A strict joint result also checks all message types. None of the 192 follow-up templates exactly matched a normalized training example. The underlying assertions and abbreviated social turn are familiar.

| Condition | Both exact / 768 | Switches / 192 | Correct questions / 768 | Extra questions | Doubt sent to review |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1.11 with follow-up designated | 408 | 36 | 548 | 156 | 36 |
| 1.12 with 1.11 reference weights and known turn types | 516 | 84 | 704 | 212 | 40 |
| 1.12 with known turn types | 660 | 164 | 748 | 76 | 16 |
| 1.12 original classifier | 660 | 164 | 748 | 76 | 16 |
| 1.12 revised classifier in the lab | 660 | 164 | 748 | 76 | 16 |
| Original fit, seed 23 | 664 | 164 | 736 | 88 | 20 |
| Original fit, seed 47 | 640 | 160 | 740 | 128 | 20 |

The 1.11 comparison receives the two statements and designated follow-up directly. Its input checks can reject additional mentions as new facts. In the second row the old reference weights use the new buffering logic and known turn types. This control helps separate the effect of refitting the reference model from changes to the interface.

Both primary classifiers recognized the types of all five messages correctly in all 768 structured conversations. Exact decisions by variant were 176 first, 168 second, 188 both and 128 neither out of 192 each. On the 1,536 claims, 748 uncertain and 624 affirmed claims received their intended treatment. The remaining 164 decisions included 76 unnecessary questions, 16 missed clarifications and 72 withheld proposals. Of 824 questions, 748 were needed.

A separate [96-message panel](challenge112/turns.json) exposed the first classifier’s tendency to label incidental language as follow-ups. It achieved 77 / 96 overall and 53 / 72 after excluding exact normalized matches. The revised model achieved 94 / 96 on this now-familiar panel. We used a separate test for the revision.

## Study 2 · A second message panel

A second agent, given no previous examples or model results, authored [128 new messages](second112/README.md). We pinned this panel and the revised classifier in a [second manifest](eval/second112.json) before scoring. Each message is tested in a new conversation after two statements about the same person’s city and colour. The task scores message classification. Answer quality is assessed separately in the memory test. The current turn is classified without access to history. The reference step receives the earlier proposals.

The deployed classifier got 118 / 128 correct, compared with 93 / 128 for the original. Without the question-mark override those results are 118 and 89. The revised classifier recognised 30 / 32 true follow-ups, with six false positives. Replicas achieved 118 and 117. A CHAT or QUESTION changed the pending review status in two cases for both primary classifiers. Neither made an unsolicited direct review proposal from a non-fact on this panel.

The [overlap audit](routing/evaluate.py) replays the recorded streams for both versions, checks token-sequence digests, masks registered names and scalar values, folds case and removes punctuation. It found 23 complete normalized matches, leaving 105 examples, of which the revised model classified 95 correctly. The audit tests the new streams in this release. It cannot exclude similar wording, familiar fragments or overlap with earlier inherited training.

## Memory and regression checks

The evaluator also simulates accepting every eligible proposal. It submits Yes, No and Unsure separately to every clarification, records approved actions under isolated trial IDs and reopens a temporary XDB image. All 2,744 events survived reopening. The historical snapshots before the 2018 updates were empty. The reader selected all 1,536 addresses in each condition correctly.

| Reply | Saved | Extra events | Correct answers / 1,536 | Both correct / 768 |
| --- | ---: | ---: | ---: | ---: |
| No | 640 | 16 | 1,376 | 664 |
| Unsure | 640 | 16 | 1,376 | 664 |
| Yes | 1,464 | 0 | 1,464 | 724 |

These are simulated replies to controlled facts. A missed clarification can pass through an inattentive review. Persistence cannot determine whether a claim is true. Keep review enabled.

The [continuity test](eval/continuity112.py) reuses the earlier 1.11 facts and follow-ups without filler. The old model scored 576 / 768, the first 1.12 classifier 580 and the revised classifier 572. The revised classifier recognised 752 of those 768 follow-ups. A further twelve development probes cover reciprocal roles, repeated doubts and six pending facts. These are diagnostic cases. Performance on arbitrary dialogue, long histories and unseen fields remains unknown.
