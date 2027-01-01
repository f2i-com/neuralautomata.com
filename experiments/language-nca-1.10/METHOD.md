# Learning when to ask

## Task and boundaries

[Language NCA 1.9](https://github.com/f2i-com/neuralautomata.com/tree/71661d7e906b820c63919740da3a3ce0b768b61c/experiments/language-nca-1.9) made a single decision about a report. In 1.10 the writer considers up to two complete claims from one speaker at one effective date. It can ask for confirmation of one, both or neither. It can also withhold a claim. A separate human decision controls storage.

Each claim requires two literal arguments in the text. The registry supports twelve single-token people and four sources. Trusts, helps and follows take two different people. City, colour and job each have [four possible values](lnca/tokens.py). The caller supplies the source and optional year. The model cannot verify a fact in the world, discover arbitrary fields, or reliably handle shared arguments, intervening names, quoted speech or pronouns.

## From words to a question

1. [Identify candidates](train110.py). The tokenizer recognizes occurrences of names and values in text order. Two occurrences form one pair, four form two consecutive pairs. In a two-claim report a punctuation or connector heuristic estimates a boundary between the middle arguments. It supplies a feature without cutting the text. The network sees the whole report once per focused pair.
2. [Encode words](lnca/roles.py). A frozen decoder from the 1M family supplies 192 features. Character spelling contributes 256 features. Registered names and scalar values use reserved slots. Another 18 features mark argument type, location, focus and approximate clause. The network does not receive the challenge ID, expected treatment or field labels.
3. [Train the writer](train110.py). A projection to 80 features feeds three shared contextual layers of widths 104, 88 and 72. The first reads neighbouring positions up to three words away. The others use offsets of 0, ±3, ±6 and 0, ±6, ±12 respectively. Token outputs mark the claim and the words qualifying that claim. A maximum over positions at each layer feeds a 112-unit hidden layer predicting three actions, seven field classes including unsupported, and a direction for relationships.
4. [Check the proposal](writer110.py). A supported action needs two compatible literal arguments, field score at least 0.80 and relationship direction score at least 0.88. A leading HOLD or hold score of at least 0.28 withholds the proposal. Direct review requires a review score of at least 0.94 and no detected cue. Other eligible writes require clarification. Token cutoffs are 0.50 for the claim and 0.55 for alphanumeric cue tokens. These scores have no probability calibration guarantee.
5. The code verbalizes the predicted fact with a short question template. The network chooses the treatment and the fact. It does not generate free-form prose. Two proposals for the same source, subject and field are both held. Questions, double-quoted text and mixed retractions are blocked at the writer. A separate explicit retraction must pass direct review and final approval.
6. [Review before saving](CHAT.md). All clarifications must be answered before reviewing any eligible actions. The low-level resolver prepares candidate rows with an eligibility flag named `approved` for the adapter. It performs no I/O. The interfaces filter those rows again for explicit final approval. An approved batch is appended to [SoftN XDB](XDB.md). The existing historical reader plans questions and reads the replayed state through 4 × 4 cellular planes. This study changes the writer and keeps the reader and propagation rule fixed.

## Training

[The generator](reports110.py) creates one or two claims with randomized fields, direction and truth status. Qualifiers can appear before, inside or after a claim, refer to an ordinal position or apply to both. It also generates unrelated details. Early development examples exposed a problem with visits interpreted as residence and clothing as colour preference. The final generator has a 9.2% chance per eligible claim of sampling an unrelated meaning when there is no shared qualifier. All three final fits used this generator before independent scoring.

The new network has **204,549 trainable parameters**. Each fit processes 1,520 batches of 128 focused claims for 194,560 examples per seed. One report can supply two examples. AdamW uses weight decay 0.01, gradient norm clipping at 1, feature dropout 0.045 and a cosine learning rate from 0.0018 to 0.00008. The loss adds action and field cross-entropies, 0.8 times direction loss on supported relationships, and 1.4 times token loss on non-padding positions. Positive claim and cue tokens have weights 1.5 and 4.

## Evaluation design

An independent agent prepared [48 sets](challenge110/README.md) without access to predictions. The [protocol](eval/protocol110.json), writer, weights, independent language and scoring inputs were [pinned](eval/frozen110.json) before inspecting the panel results. We kept seed 11 as primary. Seeds 23 and 47 repeat the fit. The [overlap check](OVERLAP.md) found no normalized complete challenge report among 322,603 training reports across seeds. All 96 component clauses used familiar fragments. Each set pairs two different fields. There are four different source and registry assignments per set, each shared across the five language variants.

The [scorer](eval/score110.py) requires both actions to match, with the exact proposed operation for each affirmed or uncertain claim. A denial must be held. All measures below precede user replies or approval. The whole-report control asks about both if either decision asks, otherwise holds both if either was held. The swap control exchanges just the decisions, keeping facts in their original positions.

| Method | Exact reports / 960 | Exact uncertainty swaps / 192 | Uncertain sent to review | Denied sent to review | Unnecessary questions |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1.10, seed 11 | 377 | 57 | 120 | 16 | 488 |
| Seed 23 | 391 | 59 | 124 | 28 | 429 |
| Seed 47 | 361 | 53 | 104 | 24 | 539 |
| Seed 11 before score thresholds | 468 | 72 | 184 | 48 | 320 |
| Single decision for both | 216 | 0 | 56 | 12 | 854 |
| Always ask about both | 192 | 0 | 0 | 0 | 1,152 |
| Exchange predicted decisions | 180 | 0 | 281 | 88 | 488 |

The thresholds reduced uncertain or denied proposals going directly to review from 232 to 136, at a cost of 168 extra questions and 91 fewer fully correct reports. Seed 11 handled 1,177 of 1,920 individual claims correctly. Of its questions, 616 / 1,104 (55.8%) were needed. The 1.9 single-record comparison declined all these four-argument inputs. Its zero complete matches reflect an interface limit. This panel cannot establish a gain over 1.9 for single facts.

## Separate checks

- **Familiar grammar.** With [1,800 new generator draws](results/localize110.json), the primary writer got 3,233 / 3,253 actions, 3,245 / 3,253 exact claim token sets and 1,602 / 1,624 nonempty cue token sets right. It held all 237 unrelated claims. These labels come from the generator. The independent panel has no gold token boundaries.
- **Attachment.** The [follow-up probes](eval/attachment110.py) use all 30 ordered pairs of distinct fields and four source assignments. They were written after inspecting the failures. Five probes hold the word multiset fixed between versions. The simple ordinal probe changes first to second. No probe was used to refit the model.
- **Database readback.** The evaluator submits 5,760 candidate decisions across the three reply branches. One temporary XDB image stores events tagged by trial. The evaluator reopens it, compares the full event stream with submitted actions, and constructs each trial’s memory independently. All 2017 snapshots are empty before the 2018 events. Each expected present-day answer includes the source and value, or Unknown when absent. Answering every question yes can rescue an unnecessary question about an affirmed claim. It can also introduce denied facts. This is a stress test of accepting every proposal, with no human accuracy assumption.
- **Limitations.** The panel tests synthetic reports and known field vocabulary. The model can miss qualifiers far from their targets and can mistake an unrelated statement for a supported fact. Neither XDB round trips nor successful cellular reads validate the language interpretation or establish an advantage over conventional storage.
