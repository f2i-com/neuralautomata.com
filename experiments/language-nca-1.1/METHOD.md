# How the short decoder handles longer plans

## Keep the base model fixed

Each adaptation starts from the same exported Language NCA 1.0 pilot, `pilot-1M-swapped-11-base`, trained from scratch on the reassigned text condition and synthetic tasks. The 1,000,608-parameter model has a 4,096-token vocabulary, five causal blocks of width 96 and three attention heads per block. Its original language training is described in the [1.0 data record](https://github.com/f2i-com/neuralautomata.com/blob/45dced43df5020ede7e8a86e06e6dd25a00405b6/experiments/language-nca-1.0/DATA.md). The new experiment ships the existing browser weights, tokenizer, adaptations and synthetic evidence. No corpus download is needed.

[Training](train_plans.py) updates 233,952 parameters in the top two blocks and final normalisation of the question decoder. The embedding and output weights are tied and frozen. We retain a separate copy of those original upper layers for interpreting statements. Deployment with both tasks therefore needs the original weights plus one patch, and four coefficients for the new cell rule. There is no new 10M or 250M language run. The 10M writer comparisons use existing 1.0 checkpoints.

## Learn which words emit actions

The [question planner](lnca/planner.py) sees only the text and a registered-name map. The codec replaces each registered name with its slot ID and tokenises other words with the exported BPE tokenizer. The aligned reader runs a fresh causal context for each word or punctuation mark. Its input is a beginning marker, the word tokens and an action marker. It compares the output with 20 frozen embeddings, comprising a blank (the existing THEN token), twelve possible people, six possible fields and STOP. Repeated token sequences share computation. A word cannot see neighbouring words.

The target is the start person, the ordered fields and STOP. Connectionist temporal classification sums over monotonic alignments that spell the target. A forced blank after each position prevents the usual repeat collapse from merging adjacent identical operations. We supply no word labels. At inference the reader takes the most likely label per position, drops blanks and validates the remaining sequence. Only a registered start, one through six fields and a final stop are legal. Intermediate fields must return people. Invalid plans are rejected. A valid plan can still be wrong.

The comparison model receives the complete question and learns to generate READ, the same start and fields, and STOP with ordinary next-token cross-entropy. Both systems have the same trainable parameters, random example stream, batch size, number of optimiser updates and maximum training depth. Their context, loss, allowed outputs and computational costs differ. The comparison tests the entire method. It cannot attribute the gain to the alignment loss alone.

## Training history and model selection

The [generator](lnca/examples.py) draws a uniform length of one to three fields, an independent relationship at each intermediate step and any of six final fields. Short questions deliberately reuse common vocabulary and templates. A development stream drawn from the same distribution used seed 817319. The three training seeds change the examples. They share one pretrained initialisation. All runs used batches of 96, AdamW with betas 0.9 and 0.95, weight decay 0.01, gradient clipping at norm 1 and a learning rate peaking near 0.0008 with warmup and cosine decay.

| Run | Steps | Development plans /600, streams 11 · 23 · 47 | Four to six reads, complete pairs /300 |
|---|---:|---|---|
| Whole sequence | 450 | 600 · 600 · 600 | 2 · 2 · 3 |
| Alignment | 450 | 600 · 20 · 600 | 300 · 0 · 300 |
| Alignment with temperature schedule | 450 | 600 · 600 · 445 | 300 · 300 · 242 |
| Whole sequence, longer run | 900 | 600 · 600 · 600 | 0 · 2 · 2 |
| Alignment with temperature schedule, longer run | 900 | 600 · 600 · 600 | 300 · 300 · 300 |

The first alignment training was unstable. We softened the logits at temperature 4 and decreased it linearly to 1 over 180 steps, then extended the run. Each longer model saw 86,400 training examples. The selected stream had 28,761 one-read, 28,871 two-read and 28,768 three-read examples. We chose stream 11, the lowest ID among the three successful longer aligned runs. All fifteen runs are included, including failures. The [protocol](eval/protocol.json) and [hashes](freeze.json) record this decision and the models before opening the independent panel and running the new tests. This is a local integrity record. The 1.0 regression questions were already known.

## Separate the tests

1. **Controlled pairs.** [Six hundred worlds](results/paired.jsonl.gz) contain two routes with disjoint intermediate nodes and different final values. A same-source edit changes the first edge or, for one read, the value itself. The first route is separately tested with a retraction and an additional source that disagrees at index floor(depth / 2), counting from zero. Each branch starts from the same pre-edit state. Missing and conflict tests score the full prefix through the first blocked address. The score checks sorted source IDs. The question is unchanged across branches.
2. **Missing middle.** This is a fresh implementation from the supplied description. No external diagnostic script was available. Each of 100 repetitions uses nine combinations of first and last verb and three choices of middle verb. A world has 11 statements, all three middle branches, three different terminal cities and a fourth city on the forced shortcut. When middle and last verbs repeat, the shortcut still stops one person early. The [scorer](eval/score.py) checks both full and shortcut paths against independently constructed references. It checks the exact store for every model. The fixed rule comparison uses the paired worlds.
3. **Writers.** [Another pass](eval/writers.py) renders each fact as a sentence, prefixes the changed first fact with “Correction,” and decodes it with each frozen 1.0 statement reader. The inputs contain one sentence, source and registry. The 14,100 presentations comprise 4,200 for the paired worlds and 9,900 for the 900 middle worlds. Identical encoded inputs are evaluated once, leaving 2,540 distinct inputs. The same frozen 1.1 question decoder then runs against the resulting operations. The writer never receives the question. Every statement is from a narrow familiar vocabulary.
4. **Independent wording.** A separate author created the [72-question fixture](fixtures/BLIND.md) without consulting the implementation or checkpoints. Eleven other names accompany each registered target, with registry order and slot assignment independently shuffled. This is an internal blind panel with related constructions. It tests the exact plan only. There is no factual world. The prompts now form a public test set within this package and should not be reused as unseen evidence after tuning.
5. **Original evidence.** The [regression](REGRESSION.md) uses archived predictions as written, including errors. Its paired score checks terminal answers for continuity with the 1.0 evaluation. Full-path scores are reported separately.

## Scope

The browser compares question decoders on structured evidence. The [command-line session](chat.py) uses a question mark to select the question reader and otherwise invokes the original statement reader. It renders the final verified field with a template. It has no automatic name discovery, cross-sentence pronoun resolution or open-ended language generation. Questions containing unfamiliar words can be misread, even with the right number of verbs. A word appearing before the subject cannot be emitted at the end by this design unless a later word happens to supply the same action.

The [cell rule](CELLS.md) is trained separately with local routing, a persistent residual latch and auxiliary supervision. A hard-coded source, person and field index selects an isolated plane. No value is passed directly to the far cell. The caller supplies this indexing scheme, the channel vocabulary and the aggregation of conflicting sources. Neither the question loss nor the memory loss trains the end-to-end conversation. Successful transfer to longer paths in this grammar does not establish general conversational reasoning.
