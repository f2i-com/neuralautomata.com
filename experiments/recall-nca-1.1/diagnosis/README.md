# Why the corner model stalls at 60%

**Both colours reach the far corner. The question almost never changes the choice between them.** For every one of 576 different-colour decisions across three frozen 1.0 seeds, the two highest-scoring colours were the two supplied facts. Asking about the other person changed the chosen colour in just **1 of 288** paired trials.

This is a diagnosis of the 1.0 checkpoints. No new NCA was trained here. [probe.py](probe.py) computes the measurements in [findings.json](findings.json). All interventions run on in-memory copies.

## The shortcut

Each seed sees the same 120 held-out contexts, two questions each. In 24 contexts the colours match. In 96 they differ. Always returning either supplied colour while ignoring the question gets both answers in each equal-colour context and one in each distinct-colour context. This gives $(2\times24+96)/240=60\%$.

| Seed | Correct /240 | First colour /192 | Second colour /192 | Changed with question /96 | Both right /96 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 144 | 94 | 98 | 0 | 0 |
| 2 | 145 | 75 | 117 | 1 | 1 |
| 3 | 144 | 164 | 28 | 0 | 0 |

The middle columns cover only different-colour questions. The networks have different preferences. Seed 3 tends to choose the first colour, whereas seed 2 more often chooses the last. They achieve nearly the same score. Across all three, 433 of 720 decisions are correct. A question-blind choice among the supplied colours gives 432.

### Which word controls the prediction?

Each change below preserves the test split. The first row compares the two questions about a given context. The other rows intervene on the statements while leaving the question intact. **TV** is mean total variation, half the sum of absolute differences in the four predicted probabilities. Zero means identical distributions. One means disjoint distributions. Only distinct-colour cases are used here.

| Change | Correct answer should | Corner decision changed | Corner TV | Broadcast decision changed | Broadcast TV |
| --- | --- | ---: | ---: | ---: | ---: |
| Ask for the other person | Flip | 1/288 | 0.0021 | 238/288 | 0.7733 |
| Exchange the two names in the facts | Flip | 6/576 | 0.0032 | 480/576 | 0.7850 |
| Exchange only the colours | Flip | 182/576 | 0.1044 | 484/576 | 0.7925 |
| Reverse the order of the two complete facts | Stay | 182/576 | 0.1044 | 76/576 | 0.1182 |

The corner model reacts almost identically to exchanging colours and to reversing whole statements. Changing a single colour to each of its other three alternatives gives much larger TV, 0.543 for the first fact and 0.492 for the second. Those single-word colour edits leave the held-out split and measure sensitivity only. Silencing the query pulse while preserving tick count also shifts probabilities, with TV 0.103 across all questions. This means that an input event can matter even when the identity of the person hardly matters.

The broadcast control uses the three standard dual-grid models from 1.0. They receive each word everywhere, read spatial means, and finish at tick 8. Their different timing, input and output geometry make this a positive control for the probes.

### Measuring the competition between colours

For facts A and B with distinct colours, let $d_A$ be the first-colour logit minus the second-colour logit when asked about A. Define $d_B$ using the same subtraction when asked about B. The question-independent bias is $b=(d_A+d_B)/2$. The response to the question is $r=(d_A-d_B)/2$. Both choices are correct when $r>|b|$, since both supplied colours always outrank the others here.

The corner model averages $|b|=0.376$ logits and $|r|=0.00426$. The response even points the correct way by more than $10^{-6}$ in only 147/288 contexts. Broadcast averages $|b|=1.386$ and $|r|=4.793$. These values describe a failure to select between the two colours, including cases in which a small probability change leaves the top choice unchanged.

## Transport and timing

With one synchronous four-neighbour step per token, a signal can move at most one Manhattan edge per tick. A 4×4 diagonal needs six steps. The question name enters at tick 7, followed by *likes* at tick 8 and seven blank ticks through tick 15. The script checks that the two question-specific states agree exactly at every cell outside the reachable region. The first reader difference occurs at tick 13 for all three seeds.

| Tick | Blank ticks after input | Reader state difference | Query TV | Correct /720 | Both right /288 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 12 | 4 | 0 | 0 | 384 | 0 |
| 13 | 5 | 0.00166 | 0.00051 | 426 | 0 |
| 14 | 6 | 0.00883 | 0.00334 | 423 | 0 |
| 15 | 7 | 0.00893 | 0.00207 | 433 | 1 |
| 18 | 10 | 0.02605 | 0.00806 | 374 | 4 |
| 25 | 17 | 0.04277 | 0.01287 | 292 | 2 |

State difference is the root mean square change across 24 fast and slow channels and the 96 paired contexts per seed, averaged over seeds. Full time traces give this quantity for all seven Manhattan distances. Even though later responses can be larger, **no tested tick from 7 to 25 gets more than 4 of 288 pairs right**. This inference-only timing sweep does not rule out a model retrained with other delays.

A vertical wall cuts all edges between the two middle columns without renormalising remaining weights. Applying the wall to the processing field alone reduces accuracy to 25.0%. Cutting only the slow field leaves the aggregate accuracy at 60.14%. Blocking both yields 25.0% and identical states across examples on the entire far side at every tick. This identifies the main route for colour information. It does not determine the usefulness of local memory at individual cells.

### A weak learning signal

At the original initialisations, the mean L2 sensitivity of the first-minus-second colour logit to the query embedding is **1.29 × 10⁻⁹**. Giving exactly the same initial weights broadcast input and mean readout, still with 15 ticks, yields **0.00287**. The corner derivative grows to 0.0219 after training. The derivative is measured separately for the seventh token in each different-colour example, before combining gradients from repeated uses of the embedding table. It measures the sensitivity of the logit contrast to infinitesimal perturbations, which can differ from sensitivity to a real name replacement.

The very small initial derivative is consistent with severe attenuation through repeated local averaging and gated updates. It does not by itself prove why the optimiser converged to the colour shortcut. At the end of training, the small response to real changes in the queried name is the more direct evidence.

## Could a different readout recover the answer?

Diagnostic decoders use frozen neural states only. The source features are the top-left fast and slow vectors immediately after the query name. The reader features are the bottom-right vectors at tick 15 for the corner models and the spatial mean vectors at tick 8 for the broadcast controls.

| Frozen feature source | Decoder | Query identity | First colour | Second colour | Asked about first? | Answer |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Corner input at tick 7 | Quadratic | 87.8% | 100% | 100% | 59.8% | 68.2% |
| Corner reader at tick 15 | Linear | 19.8% | 100% | 97.8% | 50.0% | 62.5% |
| Corner reader at tick 15 | Quadratic | 27.6% | 100% | 99.2% | 51.0% | 63.1% |
| Broadcast reader at tick 8 | Quadratic | 82.2% | 98.5% | 98.8% | 89.1% | 95.9% |

The identity is much easier to decode at the source than at the reader. Even at the source, identifying which fact the query selects is difficult. The result is consistent with weak binding near the input followed by further loss of identity during transport. A quadratic readout barely improves on the question-blind baseline at the far corner. These limited probes cannot exclude a richer nonlinear encoding.

Only this decoder section uses the entire 960-prompt factorial, including the original training set. The query-blind baseline on that set is 62.5% because a quarter of contexts have equal colours. This is a representation diagnostic, separate from held-out model performance. Diagnostic predictions use five disjoint test folds of 192 prompts each. Each fold contains three unordered pairs covering all six names exactly once, both orders, all colours and both queries. No pair appears in both decoder training and test for any fold. Targets are balanced within every fold. Predictions come from ridge regression on one-hot targets with training-fold standardisation, a standard deviation floor of $10^{-4}$, and regularisation 0.001 on the mean squared error scale. The quadratic decoder also takes all 300 products of the 24 standardised channels, including squares. Neither decoder feeds predictions back to a model.

## Reproduction

From the 1.1 experiment folder, run

~~~powershell
python -B diagnosis/probe.py
~~~

By default the script reads the sibling folder `recall-nca-1.0`. Set `--v1 PATH` to point to another local copy of the 1.0 source tree including `runs/local_matched` and `runs/matched`. The script forces CPU evaluation, compares stored checkpoint hashes and recomputes the results. `--write` regenerates [findings.json](findings.json). The recorded run used Python 3.11 and PyTorch 2.11. Different numerical libraries may slightly change fitted decoder scores. The same examples recur across seeds and interventions, so the pooled counts do not represent independent samples.
