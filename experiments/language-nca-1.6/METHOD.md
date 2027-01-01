# How Language NCA 1.6 handles historical questions

## What the system can know

Each report names a source, a person, a field and a value. The [cellular store](lnca/cells.py) keeps one 4×4 plane per active address. A write sends a pulse from the northwest corner and updates the southeast latch. A read consults that latch. A correction from the same source replaces its value. A second source can disagree. No address includes a timestamp. The system cannot reconstruct a past state from a current value.

The [reader](reader16.py) therefore learns whether to release a plan for execution. It does not predict a date label or infer when someone moved. A veto can mean an unsupported relation, a past request or simply unfamiliar English. A vetoed prompt performs no memory reads. A valid plan can still encounter missing evidence, conflicting reports or multiple inverse matches. The [dialogue wrapper](chat.py) has separate explicit rules for corrections, focus and short follow-ups.

## Two language components

The frozen 1M-class decoder produces two 96-dimensional features per word. Hashed character features add 256 coordinates. A registered name uses a slot representation. Neither language component receives facts, source identities, expected paths or the current grid.

* The [role classifier](roles15.py) starts from the 1.5 context-11 checkpoint. It retains the 448 features, three position indicators relative to the starting person, a 96-unit projection, context extending four words to each side, a pooled summary and a residual connection. Its 17 outputs cover skipped words, noun markers, six directional link roles and nine possible final reads. The word model always receives the original numeric features.
* The [support classifier](gate16.py) starts from pair-11. Its 48-unit projection feeds a context layer over the preceding, current and following word. A new bias-free matrix adds projections from offsets −2, +2, −3 and +3 before rectification. Its 9,216 weights start at zero. The network pools word and context maxima over real tokens, concatenates them and returns a logit. If its sigmoid is below 0.5, the reader declines. The score is uncalibrated.
* For support only, each all-decimal word outside the registry becomes a single shared vector with 6 in coordinate zero and zeros elsewhere. This distinguishes it from padding. There is no date range check or list of rejection phrases at inference. The control has exactly the same architecture and data but retains each original word vector. This design cannot distinguish two numbers by their numerical value. Names and mixed alphanumeric tokens are unaffected by the replacement.

The inherited 481-parameter comparator votes on every pair of operations using roles and intervening markers. The [ranker](policy14.py) sorts by wins, summed probabilities and position. It requires one starting name, one final operation in last place and a valid length. Invalid structure can prevent a lookup even when the classifier accepts. The interactive reader allows six reads and 80 input tokens. The length audit raises these limits in a separate environment.

## Supervision and training

The [generator](wording16.py) assigns roles before removing annotations. It combines a replay of the older clause generator with unfamiliar ways of describing people, actions and goals. Examples include active descriptions linked by “who”, nested passive phrases, city and occupation requests, present-time adverbs and numeric labels. The role training stream contains zero to five reads. The zero-read rows come from older supervision. Generated text can be awkward and some expressions have more than one natural interpretation.

The support stream mixes old examples with groups of four. Each new group contains a current request, an identifier, a historical request using the same digits and a second unsupported request. The last example can use past tense, a displaced date, a relative time or both a label and a past reference. The newly generated groups draw from nine years excluding 2012. The replay stream has its own years. The [date audit](DATES.md) reports exposure by stream.

The role loss combines per-word cross entropy with a 0.035-weighted terminal-selection loss. The support loss uses binary cross entropy on every row. For newly generated groups, the logit margin penalty is 0.12 times softplus of two minus the weaker positive plus the stronger negative. A second term adds 0.35 times the sum of squared probability differences inside each same-label pair. Both penalties are averaged over all groups with zeros for replay groups.

[Training](train16.py) used seeds 11, 23 and 47. Each of nine fits used 700 batches of 96, AdamW with 0.01 weight decay, gradient norm clipping at 1 and a cosine schedule. Role learning rates fell from 0.00065 to 0.00008 and support rates from 0.001 to 0.0001. Each seed starts from the same 1.5 weights. The two support variants share batches and initialization. For seed 11, 9,037 of 16,800 groups were new contrasts. [Model selection](protocol.json) fixed seed 11 and the original threshold before independent scoring.

## Separating the effects

| Reader or intervention | Exact factual paths /120 | Reordered /56 | Numbered /48 |
|---|---:|---:|---:|
| 1.5 | 90 | 43 | 12 |
| New roles, previous support | 91 | 43 | 13 |
| Previous roles, new support | 94 | 44 | 26 |
| New roles and support, original digits | 95 | 44 | 25 |
| 1.6 | 96 | 44 | 29 |
| 1.6 ignoring support | 107 | 49 | 42 |
| 1.6 links in printed order, ignoring support | 58 | 0 | 28 |

The new support check accounts for much of the improvement on numbered questions. Bypassing it also releases 37 executable plans on the 48 historical requests. The printed-order control retains the predicted final operation. Its zero on reordered questions is consistent with how that subset was constructed. These comparisons do not isolate the effect of the wider context from that of new training examples.

## Measurement

[The scorer](eval/score.py) assigns the starting name to a random registry slot, builds two routes, shuffles the evidence and changes the first fact to switch routes. One-read trials replace the value directly. Both current members of a temporal set receive the same evidence. Scoring compares every person, field, returned value and contributing source on both routes. An exact store independently checks the grid traces. The same scoring code records candidate plans, support decisions, cycles and wrong answers. A missing candidate alone cannot earn historical credit.

The interval in the main report resamples 120 paired success differences 10,000 times and takes the 2.5 and 97.5 percentiles. It excludes uncertainty about other authors, task distributions and training runs. The [secondary substitutions](eval/interventions.py) came after inspection of results. They hold wording fixed, substitute digits, move a label or add a time phrase. Values such as 0007 and 9999 are stress tests for feature invariance. The diagnostic measures plan and veto stability only. Its edited strings are correlated and contribute no additional independent examples.

Earlier published questions and demonstration requests are development material. The [independent files](challenge/README.md) use one named starting person per question and six possible final fields. They do not measure arbitrary conversation, historical storage or natural distributions of user requests. The inherited cellular memory and exact lookup agree on the tested paths. No advantage over conventional storage follows from these results.
