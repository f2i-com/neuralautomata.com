# How 1.4 chooses a read order

The old reader predicted word roles and ran a handwritten stack traversal. The [new reader](policy14.py) keeps the role model and replaces the traversal with a neural comparison between every pair of selected operations. A second neural network predicts whether the request fits the available schema. These modules receive no memory contents, correct path, depth or answer.

## From the words to a path

1. The frozen 1.3 classifier labels words. The starting person still comes from a registry. The classifier can identify an ordinary link, a prefix link, a noun marker called *open*, or one terminal field. The [role extractor](syntax13.py) returns these decisions **before** the older traversal runs. The 1.4 inference path never calls that traversal.
2. With six operations the [comparator](net14.py) scores 15 pairs. For each pair in textual order, it predicts whether the left operation should execute first. Both endpoints have three possible roles. The features also include whether each of four cues occurs strictly between the endpoints, and three signed comparisons of cue counts. Cues are open markers, ordinary links, prefix links and separators. Count comparisons use the first three cue types. Separators use the existing punctuation list and the words *then*, *and*, *next*. The two endpoint encodings, four presence flags and three comparisons give 13 inputs. The comparator has a 32-unit ReLU hidden layer and one binary logit, for **481 trained parameters**.
3. Each probability above 0.5 gives the left operation a win. Otherwise the right operation wins. A generic ranking sorts by wins, breaking ties by summed probability and then token position. The lab exposes these votes and counts circular preferences. The identities of the verbs and the answers do not enter the comparator. Even a final city, job or colour read participates in the comparisons. If the predicted goal lands in the middle, the validator rejects the plan. It never moves a misplaced goal to the end.
4. A separate [support classifier](net14.py) assigns a score to the request. A score below 0.5 vetoes the candidate. It sees the frozen decoder and spelling features of each word, with the registered name replaced by its slot. It has a 48-unit projection, a width-three context layer and max pooling over the word and context states. A linear layer gives one logit. It adds **28,609 trained parameters**. Scores are uncalibrated. Neither network sees the evidence.
5. A valid plan runs against the same [cellular store](lnca/cells.py) as 1.3. Each source, person and field has its own active 4 × 4 plane. The read comes from the southeast latch after seven update ticks. The returned name selects the next address. Missing or conflicting evidence stops the path. A terminal inverse query collects registered people with matching evidence. The exact store provides a separate check.

The new learned components have **29,090 parameters** in total. The frozen language decoder, adapter, word classifier, schema, hand-designed features, vote aggregation, validation and address selection all remain. This demonstrates learned relative order under these assumptions. It does not establish that the model acquired a general parser or that a cellular grid outperforms an exact store.

## Where supervision comes from

The [generator](tasks14.py) draws the intended field sequence first. As it writes each active or passive phrase it marks each operation with that operation's index on the intended path. The training labels compare these indices. The model never sees them. The sequence often repeats a field, so supervising the occurrences individually matters. A test can block the 1.3 traversal and change the resulting plan by changing only the comparator's votes. See [structural tests](tests/test_policy14.py).

Each order recipe uses 9,000 generated prompts per seed. The five-read recipes include two to five operations. The three-read controls include two or three. They train on all pair positions with 700 batches of 256 comparisons sampled with replacement. The optimiser is AdamW with an initial learning rate of 0.018, weight decay 0.01, gradient norm capped at 1 and cosine annealing to 0.0003. The loss is binary cross entropy on logits.

| Checkpoint family | Maximum reads in training | Interval features | Missing noun markers during training |
|---|---:|---|---|
| short | 3 | Raw counts | No |
| wide | 5 | Raw counts | No |
| brief | 3 | Presence and count comparisons | No |
| counts | 5 | Presence and count comparisons | No |
| countsTiny | 3 | Presence and count comparisons | 12% sampling probability |
| countsNoise | 5 | Presence and count comparisons | 12% sampling probability |

The gate uses 76,800 training prompts per seed, 800 batches of 96, an initial learning rate of 0.004 and the same loss and schedule. The three recipes are synthetic questions, synthetic questions with more varied or deliberately noisy context, and the latter mixed with older published questions. The final recipe samples older examples with probability 0.13. It includes supported paths of up to three reads and negative examples. Older groups labelled *inverse_relation* or *reverse* were excluded after a development check found that some valid reverse questions had been labelled unsupported under a previous schema. In particular “Who trusts Alice?” must be allowed. Supported training examples are distinct from requests about absent fields or operations. The classifier never trains on the new 1.4 panels.

The [training code](train14.py) uses seeds 11, 23 and 47 for each of the nine recipes. The default uses seed 11. Older panels are development data, including questions used directly to train the gate. The frozen 1.3 role model and its original training limitations carry over.

## What changed after the first experiment?

The [initial configuration](round1/protocol.json) used counts-11 and mixed-11. Its model and inputs were frozen before testing the first [independent panel](challenge/README.md). The ordering model matched the old traversal on the panel, but it recovered only 534/600 controlled paths. On “What colour does the person the person Miro trusts trusts like?” the classifier missed both *open* markers. The comparator saw a gap pattern absent from its ideal annotations. It ranked *colour* between the two trust links, which failed validation.

For the [revision](protocol.json), we removed all non-operation open markers from a random 12% of generated training prompts. This leaves the verbs, goal and required operation order unchanged. The new comparator was trained from scratch. The gate and frozen word model stayed fixed. All three seeds restored 600/600 on controlled paths. The first panel was already visible, so it now counts as a development comparison for the revision.

A new independent author prepared the [replication](replication/README.md). The revised code, scoring program and model were frozen before opening it. Its two question files were then bound to the model by a [second manifest](replication-seal.json). Both panels were written by separate AI agents given a task specification, without access to the model, earlier material or training code. Neither has human agreement labels. Their difficulty differs. They should be reported separately.

## How we measure success

The [scorer](eval/score.py) gives a reader the question and registry. It creates two possible memory paths sharing the starting slot and otherwise using distinct intermediate slots. Facts are loaded as shuffled typed reports. Replacing a single report at the start changes the correct result. A success requires the complete trace in both states, including people, fields, values and evidence sources. Every predicted trace is cross-checked against an exact store. The canonical control keeps the world fixed and changes the first panel's phrasing.

A question counts as reordered only if its intermediate field sequence differs from the order in which those verbs appear in the text. Moving a terminal word alone is insufficient. Literal and reverse controls use the old role predictions and defer the goal. The stack and literal controls are also scored with the same support gate as the new reader.

Unsupported requests count as declined if the final system issues no plan. The reports also distinguish a classifier veto from a failure to form a valid plan. An attempted lookup ending in Unknown is an acceptance. The [error analysis](results/diagnosis.json) identifies what could be fixed by changing only the operation order. Its checks run in sequence, looking for a veto of a correct plan, a wrong start, a wrong terminal, a wrong collection of links and finally a wrong permutation. Several errors can coexist.

The browser and the command line have different purposes. The lab isolates planning on supplied reports. Chat retains the earlier statement reader, scripted follow-up and correction handling and templated replies. The dialogue checks are regression tests. No part of this evaluation establishes broad conversational understanding.
