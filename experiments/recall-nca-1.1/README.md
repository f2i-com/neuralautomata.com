# Recall NCA 1.1 · Carrying the question

[Open the interactive replay](https://neuralautomata.com/experiments/recall-nca-one-one/) · [Standalone HTML](viewer/Recall%20NCA%201.1.html) · [Diagnosis of 1.0](diagnosis/README.md) · [Condition means](summary.csv) · [Per-seed results](seeds.csv) · [Reproduction](REPRODUCE.md)

**The 60% plateau came from losing the distinction between the questions.** Both colours reached the far corner, but the decision changed only once in 288 pairs when the queried name changed. Keeping a short, local path for the incoming signal made the question usable. On the familiar two-fact template, the best 1.1 model scored **94.4%**. Erasing all intercell messages reduced every architecture to **25%**.

Adding a slower field improved immediate recall in the one-rule comparison. Extra learned rules brought no consistent gain. A separate delay curriculum taught the slow state to retain information after the entire fast field and all in-flight signals were erased. New combinations of familiar people remain a serious failure.

![Recorded replay showing how a change in the question propagates to the far corner](viewer/preview.png)

## What stalled in 1.0?

The original question pair is *Will likes red. Bill likes gold. Will likes …* and the same facts followed by *Bill likes …*. Of the 120 held-out contexts, 24 have matching colours. A model that selects either supplied colour without consulting the question gets both answers on 24 and one answer on 96, yielding 144/240 or **60%**. The three 1.0 corner seeds got 144, 145 and 144. Their preferences for first and second colour differed, so “always copies the last colour” is too specific.

* On **all 576** different-colour decisions, the two supplied colours occupied the two highest positions. The question-independent difference between their logits averaged 0.376 in magnitude. Changing the queried person moved the corresponding half-difference by only 0.00426.
* The query entered on tick 7 and first reached the reader on tick 13. The model had enough ticks. Adding even more silent updates through tick 25 never gave more than 4/288 correct pairs.
* Frozen-state quadratic probes decoded the queried identity at 87.8% near the input and 27.6% at the reader, where the two colours could be decoded at 100% and 99.2%. These diagnostic fits used the whole factorial with grouped folds. They are separate from the test predictions.
* At initialisation the average norm of the first-minus-second colour logit gradient with respect to the query embedding was approximately 1.29 × 10⁻⁹. With the same initial weights and 15 ticks in the broadcast control it was 0.00287. Weak initial credit assignment and later loss of identity are both consistent with these findings. The experiments do not isolate a unique optimisation failure.

[Full probes and caveats](diagnosis/README.md) · [Numerical evidence](diagnosis/findings.json)

## What changed

All four primary 1.1 models receive each word only at the **upper left** and predict only from the **lower right**. Each update can cross one orthogonal edge. No global pooling, attention, external fact retrieval or direct signal-to-classifier route is present. Both versions receive the same eight tokens followed by seven empty ticks. The answer is a training target only.

The directed grid takes a mean over existing north and west neighbours. Along the top and left borders a cell has one incoming edge. At the upper-left source there are none. This removes dilution by three zero neighbours on the boundary. Each cell keeps a fast state F, optional slow state M and an eight-component outgoing signal S. The signal carries the entire input stream with a learned local correction. For cell i, let A be this sparse neighbour operator. The simultaneous step is

~~~text
Xᵢ      = inputᵢ + (A S)ᵢ
Sᵢ next = Xᵢ + 0.125 tanh(Wsend [Xᵢ, Fᵢ])
Fᵢ next = rule_fast(Fᵢ, (A F)ᵢ, Xᵢ, Mᵢ, rate=1)
Mᵢ next = rule_slow(Mᵢ, (A M)ᵢ, Xᵢ, Fᵢ next, rate=0.5)
~~~

The signal skip and edge directions are designed. The embedding, corrections, gate weights, channel updates and final readout are learned. A rule network projects its concatenated inputs to channel gate logits g, optional mixture logits a and K vectors v. Its step is

~~~text
p = softmax(a)                       or 1 for a single rule
proposal = sum over r of pᵣ tanh(vᵣ)
next = old + rate sigmoid(g) ⊙ (proposal − old)
~~~

Only the local fast update can feed the same tick's slow update. Neighbour messages always use the previous tick. A single-field model omits M. The reader is a linear map of the far cell's F and, when present, M. The carried state is numerical, persists during an episode and starts at zero for a new example. There is no explicit key, name parser or programmed answer.

## Immediate recall

Each primary model was trained on the same 720 questions and tested on 240 held-out combinations. Each of ten seeds used 1,200 AdamW updates of 64 examples. Batch indices are identical across architectures within a seed. The schedule, input vocabulary and time budget match across 1.1 variants. The four widths approximately match parameter counts. Changing the number of rules also changes width. Compute is not held constant.

| Model | Channels per field | Parameters | Accuracy ± seed SD | Paired | All four | Cut links |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.0 corner, 3 seeds | 12 | 5,566 | 60.1 ± 0.2% | 0.3% | 0.0% | 25.0% |
| One rule | 33 | 5,502 | 89.0 ± 4.6% | 74.2% | 68.3% | 25.0% |
| Three rules | 23 | 5,657 | 89.2 ± 5.6% | 73.6% | 66.7% | 25.0% |
| Dual, one rule | 19 | 5,476 | **94.4 ± 2.2%** | **86.3%** | **80.6%** | 25.0% |
| Dual, three rules | 13 | 5,644 | 90.9 ± 2.5% | 78.2% | 71.7% | 25.0% |

Paired accuracy requires both questions right for each of 96 contexts with different colours. All four requires both questions before and after swapping the two colours, over 48 unique groups. Swaps reuse held-out examples. Seed SD is the sample standard deviation in percentage points. Scores should not be interpreted as thousands of independent test cases.

The closest 1.0 to 1.1 comparison uses three rules, two fields and seeds 1–3. Accuracy rose from 60.1% to 90.7% and paired success rose from 0.3% to 78.1%. With one rule and two fields the first three seeds scored 93.6% and the next seven 94.8%. This compares complete systems. Input embedding, width, neighbourhood and signal path all changed.

Adding memory to a one-rule model improved mean accuracy by **5.38 points** and won 9/10 seed comparisons. With three rules the difference was +1.75 points, with five wins, four losses and a tie. Adding rules changed single-grid accuracy by +0.13 points and dual-grid accuracy by −3.50 points. The [paired contrasts](interventions.json) include exact sign-flip fractions for description. Shared example streams reduce one source of variance, but weight shapes and initialisations differ. No multiplicity correction or independent confirmation split was used.

### How much work does the relay do?

The following controlled runs use three rules, two fields and the first three seeds.

| Communication allowed throughout training and testing | Accuracy | Paired |
| --- | ---: | ---: |
| Directed state messages, no signal relay | 72.5% | 33.0% |
| Fixed signal relay only, no state exchange | 82.6% | 56.9% |
| Fixed signal relay with state exchange | 88.1% | 71.2% |
| Locally corrected signal relay with state exchange | 90.7% | 78.1% |

The fixed relay already helps substantially. At initialisation the mean query gradient norm in the directed model without the relay was 1.23 × 10⁻⁷. With a fixed relay it was 0.0157, very close to the learned-residual variant at 0.0157. In the latter, removing the signal path at inference gave 25.6% across ten seeds. Removing fast and slow neighbour exchange but retaining the trained signal path yielded 76.5%. The inference cuts also change the distribution, so the retrained controls above matter.

Cutting a vertical wall between columns two and three left the reader independent of the question and gave 25% for all primary models. With only four blank ticks no model could distinguish the two questions. These tests prove dependence on local communication in the corner setup. **They do not prove a need for two dimensions.** Every cell at the same Manhattan distance receives identical messages under this geometry and initialisation. A chain with seven locations can reproduce the symmetric computation. The test suite checks this symmetry.

## What the slow state remembers

A separate study increased the pause between facts and query through 0, 2, 4 and 6 silent ticks over 600, 200, 200 and 200 updates. During the last block, half the examples had their entire processing grid and every outgoing signal reset immediately before the question. Six blank ticks allow the last fact to reach the far corner first. There is no replay from the original tokens after the reset. These checkpoints are distinct from the immediate-recall models.

| Ten seeds | Intact, 6 ticks | Reset after 6 | Paired after reset | Reset after 12 | Reset after 24 | Shuffled memory after 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dual, one rule | 90.0% | **86.1%** | 67.0% | 83.0% | 74.3% | 23.4% |
| Dual, three rules | 77.7% | 73.2% | 37.3% | 72.7% | 69.9% | 24.1% |

Erasing the remaining memory as well produced 25% for both. Keeping only the far cell's memory gave 53.3% for the one-rule system. Keeping every memory cell except the far cell gave 80.2%. This shows useful information can travel from earlier locations after processing state is removed. It does not distinguish redundant copies from specialised representations.

The training schedule was important. Training the one-rule dual grid from scratch with a constant six-tick gap and interruptions gave only 61.1% after the reset. Ramping up the delay without practising resets gave 60.7%. Combining both gave 86.7% for the same first three seeds. A model trained only on immediate questions performed poorly after the six-tick wait and reset, at 49.4% across ten seeds.

## Stress tests

To break the diagonal symmetry, two statements were injected at separate locations, the upper right and lower left, while the question entered the upper left. The directed paths from the two facts can first meet only at the lower-right reader. The query still travels six edges, while each fact travels three. This is a separate task with an informative input location, so its higher numbers do not improve the original score.

| Layout and split | One rule | Three rules | Dual one | Dual three |
| --- | ---: | ---: | ---: | ---: |
| One source, held-out combinations, 3 seeds | 87.5% | 87.4% | 93.6% | 90.7% |
| Three sources, held-out combinations, 3 seeds | 93.1% | 98.1% | 99.9% | 94.4% |
| One source, whole name pairs withheld, 3 seeds | 61.1% | 62.2% | 62.3% | 60.2% |
| Three sources, whole name pairs withheld, 3 seeds | — | — | 62.7% | 66.8% |

All links cut still gave 25%. A single vertical wall in the three-source layout can leave one fact on the reader's side. It blocks the query but need not reduce accuracy to chance.

The alternative split reserves both orders of Will/Bill, Maya/Tess and Luca/Noor, with all colours and both questions. It has 768 training and 192 test questions. Its question-blind shortcut scores 62.5%. The single-source, one-rule dual model achieved 100% training accuracy but only 62.3% test accuracy and 2.3% paired success. All four main models got **zero** complete four-answer groups on this split. The model can rely on familiar pair-specific features. The 94.4% result is not evidence of a general name-binding rule.

## Scope and limits

This study is separate from [published Recall NCA 1.0](https://neuralautomata.com/experiments/recall-nca-one/). The replay contains measured seed-1 traces, including deliberately selected failures. It does not generate new predictions in the browser. The PyTorch model supports fresh prompts through [the Python example](REPRODUCE.md). No general language, personal memory or long-running conversation claims follow from this synthetic test.

The main conclusion is narrower than the accuracy gain. A short signal path and a trained slow state can improve communication and retention under controlled conditions. Replacing one learned rule with three at similar parameter count did not reliably improve either. A useful next test would hold out entire pairs in repeated folds and compare against a recurrent chain with matched bandwidth and readout. That addresses the remaining generalisation and topology questions before considering larger training runs.
