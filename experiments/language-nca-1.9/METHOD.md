# How Language NCA 1.9 decides what to write

## Study 1 · Scope and argument order

The test asks whether the speaker asserts the main fact. “I forget the street, but Alice lives in Sydney” supports a city update. “Alice lives in Sydney, as far as I know” expresses doubt about the city. A secondhand account without endorsement also calls for withholding the change. These are conventions of this experiment. The model has no means to confirm the speaker’s honesty, check a cited document or infer a source’s track record.

The speaker, optional year and registry are supplied separately. The task supports up to 12 one-word names, four sources, three directed relationships and three scalar attributes with four values each. The writer proposes one operation per report. Unknowns, conflicts and earlier dates are handled by the inherited reader. The first study uses the original 1.8 writer and its gate as the comparator.

### Architecture

[Markers](train18.py) find literal names and values. The 1M backbone and earlier extended language adaptation stay frozen. Names are replaced by local first and second markers, and scalar values share another marker. [Features](lnca/roles.py) provide 192 decoder and 256 spelling channels per token. Eight additional position and argument indicators distinguish text before, between and after the arguments, first and second person, and the three scalar types. The types are available to the 1.9 head. It cannot see a person's persistent ID or the factual value. This change from 1.8 means that a gain in field accuracy cannot be attributed solely to better language understanding.

The [159,036-parameter network](train19.py) projects each position to 80 features. A seven-position window feeds a 96-unit layer. An 80-unit layer then combines the local vectors at offsets 0, ±3 and ±6. Maxima over the three layers feed a 112-unit hidden layer. Twelve outputs describe four report types, six fields plus unsupported, and reversed argument order. A learned direction is used for relationships. Types determine direction for attributes.

| Report type | Meaning | Desired change |
|---|---|---|
| Clear | Speaker asserts the fact | Exact write |
| Aside | Uncertainty concerns an incidental detail | Exact write |
| Qualified | Main fact is uncertain, denied or hypothetical | None |
| Source | Unverified attribution without endorsement | None |

[The decision rule](writer19.py) sums the first two class probabilities. An eligible candidate needs at least 0.96 for assertion, 0.80 for the field and 0.90 for direction. Scores are uncalibrated. The type label is the largest of the four probabilities. It is possible for a clear label to accompany a withheld proposal. Names and values must point to two different, compatible literal arguments. A structural check rejects questions, double-quoted text and misplaced retraction commands. For example, a correct assertion expressed as a rhetorical question with an answer can be lost this way. The extensive 1.8 list of veto words is absent from the main 1.9 decision.

The code handles the explicit “I retract that” prefix before inference. A confirmed retraction clears the corresponding source, person and field without checking that the older value matches. The chat wrapper handles short corrections, limited pronouns and date prefixes. Neither independent panel relies on that wrapper.

### Training

[The generator](language19.py) produces short English examples with marked actors and targets. It reuses the earlier grammar and expands occupational descriptions, expressions of trust, passive forms, attributed reports, denials and uncertainty about separate details. Some synthetic combinations are awkward. “Ada” and “Bea” are placeholders in the training strings. Arbitrary identities are substituted at inference. About one fifth of the aside and qualified branches use paired confidence constructions. The decoder learns a field, the direction where relevant, a four-way label and the binary assertion decision jointly. Unrelated examples receive the unsupported field and a non-assertion target.

Each of three runs uses 172,800 examples in 1,350 batches of 128 with AdamW, learning rate 0.0017 decaying to 0.00008, weight decay 0.01, input dropout 0.055 and gradient norm clipping at 1. The loss sums categorical cross entropy for scope and field, plus direction binary cross entropy weighted by 0.8 on relationships and assertion binary cross entropy weighted by 0.35. Seed 11 was selected by convention before evaluation. Seeds 23 and 47 change both generated examples and initialisation. They measure sensitivity to those choices.

A first development run dropped simple past reports and accepted some negated and modal claims. We expanded those families and retrained before inspecting the independent prompts. Examples from the 1.8 panel and stress set informed the design, including the city qualification and occupation phrasings. The [1.8 replay](REGRESSION.md) is consequently a development result. It includes both gains and regressions.

### Independent design and controls

A separate AI agent, without the training files, wrote [72 sets](challenge19/README.md). We compared normalised complete templates against 806,688 reference rows. The [audit](OVERLAP.md) excludes a set whenever any of its four reports matched. The retained 71 sets contain familiar words, subphrases and ideas. This is a test of new combinations of language in a small domain. Substitutions of the same wording are correlated observations. The number of distinct sets matters more than the raw number of statements.

The [frozen protocol](eval/protocol19.json) and [hash list](eval/frozen19.json) precede the first inspection of these prompts by the model developer. They record a local study design. They are not an external preregistration. Four source blocks and two actors per block yield eight histories per set. Initial relationships swap the two named people. Each source block uses a separate registry, with separate XDB trial IDs for the two actors. The four queries use different cutoffs.

| Year | Input | Expected value after this report | Read cutoff |
|---|---|---|---|
| 2006 | Helper trusts the subject | Establish the first hop | — |
| 2010 | Clear fact A | A | 2012 |
| 2014 | Doubtful alternative B | A | 2016 |
| 2018 | Definite B with doubt about another detail | B | 2020 |
| 2022 | Unverified report of A | B | Latest |

The [scorer](eval/score19.py) compares actions against the exact source, person, field and value. The two cases about A form a matched source pair. The two about B form a matched scope pair. Correct withholding means no mutation of any field. All four must pass for a complete history.

The isolated [XDB adapter](XDB.md) stores model-approved actions automatically during scoring, including mistakes. The full panel submitted 2,880 decisions, including 576 helper links. Exactly 1,248 events returned from a fresh process after saving, including 80 unwanted reports. No user files or services were used. Events are separated by trial and replayed in effective-year order on the existing 4×4 cellular planes. The reader must select the date and both addresses, and return the expected values and source at both hops. Correctness of a later read alone cannot identify a bad write if a different write happened to deliver the right value. Both event and retrieval scores are retained.

| Decision rule on 71 sets | Correct writes / 1,136 | Incorrect value or address | Unwanted / 1,136 | All four / 568 |
|---|---:|---:|---:|---:|
| 1.8 | 208 | 0 | 24 | 0 |
| 1.9 field, type, order and structural checks only | 1,016 | 0 | 1,024 | 0 |
| 1.9 plus the old wording veto | 312 | 0 | 8 | 48 |
| 1.9 with assertion cutoff raised to 0.999 | 376 | 0 | 24 | 24 |
| 1.9 seed 11 | 576 | 0 | 80 | 112 |
| 1.9 seed 23 | 592 | 8 | 56 | 136 |
| 1.9 seed 47 | 550 | 16 | 64 | 118 |

[Matched controls](eval/controls19.py) use familiar constructions. Each of 384 scope pairs moves uncertainty between clauses while preserving the sorted token list, including punctuation. A classifier using word counts alone cannot distinguish them. Another 384 pairs vary verified versus unverified descriptions across two positions. These controls do not test new wording.

## Study 2 · Locating the uncertain detail

After seeing the first study’s 80 unwanted proposals, all classified as asides, we added a [52,601-parameter token classifier](guard/detail.py). It reuses the first 76,800 training examples from seed 11. For positive aside examples we labelled the known incidental detail with a dictionary built from the generator, dropping the initial “the”. Exact matches provide weak supervision. All other tokens receive negative labels, including words in qualified reports. The dictionary is only used to construct training labels.

The classifier uses frozen word features, a projection to 48 channels, local and dilated layers of 56 and 40 units, and a binary score per word. It trains for 800 batches of 96 with positive labels weighted fivefold. For proposed asides it selects the highest-scoring non-argument word, requiring a score of 0.85, then extends through adjacent qualifying words. A missing span blocks the operation. The check cannot promote a rejected report. It does not require the selected word to be a noun, or prove that it is truly the object of the uncertainty.

[On replay](results/detail19.json), 16 unwanted changes remained, all substitutions of two phrasings. In one, the selected “swatches” related directly to the proposed colour. In the other the model selected “When” at the beginning of a sentence about helping. This is a post hoc analysis of the original panel. The replay used an isolated database and returned 1,032 events including helpers.

A second AI agent independently produced [48 further sets](audit19/README.md). The extra model, [scorer](guard/evaluate.py), prompts and [hash list](guard/frozen.json) were frozen before the developer examined the audit. Four sets contained an exact overlap with earlier writer training. All 44 remaining sets were tested with four substitutions each. This panel intentionally fixes a simple core clause and varies the surrounding context. Its results are specific to that easier design.

The extra check reduced unwanted proposals from four to zero out of 352 while reducing correct writes from 115 to 56 out of 176. In “Ceri lives in Perth, though I forget which street”, the locator missed the detail. A conservative filter can protect a ledger at a substantial cost to recall. The browser therefore shows the original decision, the extra check and the previous value separately and requires review.

[Study 1 results](results/score19.json) · [Detailed traces](results/traces19.jsonl.gz) · [Study 2 results](results/detail19.json) · [Reproduction](REPRODUCE.md)
