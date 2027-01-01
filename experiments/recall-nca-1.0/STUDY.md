# Recall NCA 1.0 · Research report

**Can evolving patterns on persistent two-dimensional grids learn useful representations of language?** These experiments show learned name–colour binding and state that remains useful after one grid is cleared. They do not establish that multiple local rules outperform a single rule, that two-dimensional structure is necessary, or that the models understand unrestricted language.

The strongest evidence against a spatial interpretation came from two controls. A network trained without any neighbour messages matched the full dual grid. Requiring messages to travel between opposite corners eliminated almost all paired success. The most useful training change was to interrupt the processing state during training. Adding a sleep step to this training regimen gave weaker retention than interruption training alone.

## 1. Reproducing the pilot

The supplied archive includes three experiments. The [pilot audit](pilot/README.md) checks all 32 sets of weights, the two directional gradient checks for each architecture, the actual Recall memory replay, and all 20 reported main rows. The original probability arrays reproduced with zero observed error. Fresh NumPy training matched 15 of 20 main checkpoints exactly. Five three-rule checkpoints differed by at most five correct predictions out of 240. Pinning NumPy 2.3.5 produced the same local results as 2.4.3. The remaining discrepancy is unresolved.

| Original 4×4 processor | Saved mean | Retrained mean | Saved paired | Saved all four |
| --- | ---: | ---: | ---: | ---: |
| One rule, width 22 | 69.63% | 69.63% | 35.52% | 23.33% |
| Three rules, width 12 | 76.08% | 75.71% | 42.81% | 30.63% |

The apparent benefit from three rules depends heavily on a single collapse. Excluding seed 5 in a sensitivity check changes the three-rule advantage from +6.46 to −0.14 percentage points. Crossing initialisation and minibatch seeds rescued that collapse with either change. The shortest early trial was geometrically incapable of transporting the query to the reader in time. Five transfers were available and six were required. In the main pilot, four extra blank ticks before the question reduced both means below 49%.

The pilot's programmed memory corrects, consolidates, saves and restores two literal facts. It returns the same six input tokens the direct test supplies. The gradient path ends at the learned processor. This distinction motivates both the learned slow grid and the independent controls below.

## 2. Model

[The cell implementation](cells.py) holds a processing field $F$ and an optional memory field $M$. Each has $C$ channels per cell. The initial state is zero. A token $x_t$ creates a pulse $U_i=E[x_t]\odot P_i$ with a trained embedding and a learned location-specific multiplier. No previous tokens, keys or labels are consulted. The default input reaches every location. The corner variant multiplies this pulse by an indicator of the top-left cell. A blank has zero pulse.

For a field $S$ and local inputs $I_i$, the shared update is

$$
N_i = \frac{1}{d}\sum_{j\in\mathcal{N}(i)}S_j,\qquad
z_i = W[S_i,N_i,I_i]+b .
$$

Here $d$ is 4 for orthogonal neighbours, 8 for a radius-one square, or 24 for a radius-two square, excluding the centre. Outside values are zero, with a fixed denominator even at edges. All cells read the same pre-update field. Split $z_i$ into $C$ channel gate logits $g_i$, $K$ rule logits $a_i$ and $K$ proposals $v_{ir}$ of width $C$.

$$
p_i=\operatorname{softmax}(a_i),\qquad
H_i=\sum_{r=1}^{K}p_{ir}\tanh(v_{ir}),\qquad
S'_i=S_i+\rho\,\sigma(g_i)\odot(H_i-S_i).
$$

For $K=1$ the rule probability is one and there are no rule logits. The channel gate and rule mixture have separate jobs. The former controls how much a channel changes, the latter which proposals contribute. The convex update bounds each channel in $[-1,1]$ from zero initialisation.

* The fast grid takes the pulse and the corresponding old memory cell, with $\rho=1$. It can repeat for several propagation steps with the same inputs. A one-field model omits the memory input entirely.
* The slow grid takes the updated fast cell and pulse with $\rho=0.5$ by default, once per token. Both directions have trainable projections within the affine maps. In the hierarchy a 2×2 average maps processing cells and pulses to a half-width grid. Each smaller-grid output returns to the corresponding four cells.
* During sleep the fast grid stays fixed. The memory update uses a zero fast input and a learned rest vector in place of the pulse. No labels or history are replayed. This vector starts at zero and receives a gradient only in training that actually uses sleep.
* A linear head on concatenated spatial means predicts four logits. The corner variant reads only the bottom-right cells. There is no attention in this path. The GRU and causal attention networks in [baselines.py](baselines.py) have their own weights and never generate cellular-model answers.
* State persists token to token and can be passed between calls. Independent episodes start clean. The browser stores state in the current session. There is no persistent personal profile, learned disk store, or claim of indefinite retention.

## 3. Matched association study

The 960 combinations contain two distinct names drawn from six, two independently chosen colours from four, and two questions. Each input is eight words, for example *Will likes red Bill likes gold Will likes*. Held-out examples have name and colour indices summing to zero modulo four. Both questions stay together. The split has 720 training and 240 test questions. **Paired** requires both answers in one of 96 different-colour contexts. **All four** requires both answers in both assignments of the colours over 48 groups. Swapping colours permutes the same split. It supplies a consistency check, not another independent sample.

The 300-update first run scored 65.4% for one rule, 62.9% for three and 68.3% for two fields. The main comparison used 1,200 AdamW updates per seed, batches of 64 sampled with replacement, cross-entropy on the final token, learning rate 0.008, decay 0.001 and gradient norm clipping at 1. No early stopping or checkpoint selection. Each seed saw the same example stream across models, totalling 614,400 non-blank input tokens per model. Parameter counts are within 3.3% of the dual grid. Widths differ. Compute and effective capacity differ. Results are exploratory because the same holdout informed later experiments.

| Model | Parameters | Train | Test ± seed SD | Paired | All four |
| --- | ---: | ---: | ---: | ---: | ---: |
| One rule, 27 channels | 5,566 | 100.0% | 92.4 ± 2.4% | 81.3% | 72.2% |
| Three rules, 19 channels | 5,384 | 97.8% | 91.4 ± 2.4% | 79.9% | 75.0% |
| Dual grid, 3 rules, 12 channels | 5,566 | 97.4% | 91.7 ± 3.1% | 80.9% | 73.6% |
| GRU, width 28 | 5,604 | 99.7% | 93.2 ± 0.6% | 83.3% | 77.8% |
| Causal transformer, 1 layer | 5,549 | 63.3% | 60.0 ± 0.0% | 0.0% | 0.0% |
| Causal transformer, 2 layers | 5,594 | 66.2% | 62.5 ± 4.0% | 8.3% | 1.4% |
| Dual grid trained without neighbours | 5,566 | 96.9% | 92.2 ± 2.7% | 81.9% | 75.0% |
| Dual grid, corner input and readout | 5,566 | 63.3% | 60.1 ± 0.2% | 0.3% | 0.0% |

Each row averages seeds 1–3. SD is the sample standard deviation in percentage points. Exact counts, negative log likelihood and ablations are in [benchmarks.csv](benchmarks.csv) and [the individual logs](runs/). Always returning the last colour earns 60% and fails all distinct pairs. The transformer controls used two heads, fixed sinusoidal positions, no dropout, and widths 24/49 or 16/43 for the model and feed-forward layer. The first has only one attention operation to integrate the uncontextualised words. The deeper control was added after its weak result. Neither configuration was tuned independently. This comparison cannot rank model families in general.

### Does the grid matter?

With the trained dual model, forcing uniform rule weights dropped the mean to 52.9%, zeroing the memory throughout to 71.4%, and cutting neighbours at inference to 81.7%. These interventions change the input distribution. **Retraining with communication disabled reached 92.2%.** The broadcast pulse and pooled output let many recurrent cells solve the task independently. Cells can learn to use a signal without needing it for this benchmark.

To require local transport, the corner test adds seven blank ticks after the question and removes the global readout. At 300 updates it scored 59.6%. Two propagation steps with four blanks yielded 52.5%. At the matched 1,200 updates the seven-blank variant answered only one of 288 paired trials across seeds correctly. Blocking neighbours gave 25%. Some colour information traversed the grid, with little evidence for binding to the queried name. This variant changes both injection and readout and has unused spatial multipliers. It is a stress test, not a clean estimate of a single design change.

Single-seed, 300-update screens held the 12-channel width fixed. Four-neighbour dual scored 68.3%, eight neighbours 67.5%, 24 neighbours 66.3%, four rules 61.7%, eight rules 66.7% and two propagation steps 61.7%. An 8×8 fast grid with 4×4 slow grid scored 77.9%. It also had 6,142 parameters, different initialisation and more compute. No ranking follows from a single seed. Sizes 16 and 32 passed forward, backward, shape and stencil tests only.

## 4. What the slow grid retained

For every memory-only test we process the six fact tokens, **clear the entire fast grid**, intervene on the slow grid and read the two question tokens. Only the slow state can carry information across the interruption. Both questions share the same mask. In the interrupted condition, half of each training batch receives a fast reset plus independent erasures with probability 0.25 and a single sleep step before the query. The other half is intact. A further matched control receives the same interruptions and skips sleep during training.

| Training | Ordinary test | Clear fast | Clear fast + sleep | 25% erased | 25% erased + sleep | 25% erased + 4 sleeps |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Standard | 91.7% | 65.4% | 61.3% | 63.3% | 59.4% | 47.6% |
| Interrupted with sleep | 86.0% | 81.8% | 82.9% | 80.8% | 82.6% | 73.6% |
| Interrupted without sleep | 89.3% | 86.8% | 80.0% | 86.7% | 79.4% | 60.8% |

The app shows this fixed-mask benchmark. After sleep the interrupted model gained 13 correct decisions out of 720 damaged queries and 8 out of 720 intact ones. The difference is just **0.69 percentage points**. It would be misleading to attribute every improvement to repair. A sleep step also adds recurrent computation.

The [repeated-mask study](runs/memory.json) tests ten mask streams at each dose. Within each stream, masks are nested by dose and reused across models and both questions. Each table entry aggregates 7,200 decisions on the same 240 questions. These are repeated observations, not thousands of independent examples.

| Slow cells erased | Standard awake | Interrupted awake | Interrupted after sleep | Trained without sleep, awake |
| --- | ---: | ---: | ---: | ---: |
| 0 of 16 | 65.4% | 81.8% | 82.9% | 86.8% |
| 4 of 16 | 63.4% | 81.0% | 82.8% | 86.9% |
| 8 of 16 | 57.7% | 75.5% | 81.3% | 86.5% |
| 12 of 16 | 45.4% | 63.8% | 70.7% | 74.1% |
| 15 of 16 | 27.5% | 38.1% | 44.6% | 40.2% |
| 16 of 16 | 25.0% | 25.0% | 25.0% | 25.0% |

For interrupted training with sleep, randomly permuting intact cell positions gave 81.7% versus 81.8% in place. Permuting entire memories among contexts gave 24.6%. The state carries information and exhibits redundancy. The very small position effect is consistent with replicated or exchangeable features. There is no demonstration here of a necessary spatial code, self-repair of individual vectors, or long-term consolidation.

### Explicit storage controls

The [Recall, Map and graph controls](controls/README.md) each answered 240/240 questions and every distinct pair. They receive explicit subject, relation and value triples plus a query path. They need no training and do not parse raw language. The Recall grid adapts competitive prototypes but stores literal values and checks labels and revisions. Its writes, replication, correction and sleep schedule are programmed. The graph follows association links. None supplies answers to a learned grid.

At 25% erasure Recall retained 225/240 answers and the Map and graph 180/240 each. Sleep made no immediate difference. In a separate two-hit test with 50% erasure per hit, intervening sleep raised Recall retention from 1,603/2,400 to 2,100/2,400. Disabling prototype replay matched these counts. Copy redundancy explains this result. The physical units and replication budgets differ between stores and neural vectors. Missing explicit facts count as errors, while the neural classifier always guesses.

## 5. Transfer, sentence completion and dialogue

The pilot uses one sentence shape and a known vocabulary. On the standard dual grid, a third person yielded 48.2%, a corrected first colour 39.9%, six distracting words 47.6%, 24 distracting words 34.0% and passive phrasing 44.3%. Repeating the first fact yielded 62.8%. The two new names both map to the same unknown token. This gives a 60% query-blind ceiling on that test. The observed 57.8% cannot demonstrate unfamiliar-name binding. Distractor and passive words have no training examples in the pilot-only runs.

The [progressive trainer](train.py) then ran ten 160-update blocks through single associations, Will/Bill, full pairs, three people, corrections, repeats, delays, one link, competing links and a final revisit of pairs. The training generator excludes held-out pairs even as contiguous six-word subsequences of longer examples. Training stale colours vary, while the common correction test uses a cyclic stale colour. The 16 Will/Bill probes reached 100%. The dual average on the original test was 85.7%, on corrections 49.4%, on short delays 68.1%, on long delays 59.6% and on competing two-hop paths 60.1%. A single explicit link can reveal the target without the final question. The competing-link test queries each of two sources under both target assignments. Its result remains consistent with a shortcut. These lessons used more updates and different data than the matched study.

### Language extension

[The word model](language.py) continues from each progressive checkpoint. It preserves the grid weights, copies embeddings and colour output rows, and expands to 66 tokens and 7,644 parameters. It predicts words autoregressively without a pretrained model. Each of three stages gets 160 updates of 32 sequences at learning rate 0.004. The completion objective predicts all tokens including punctuation and the end marker. For reading and dialogue, the prompt conditions the state and the loss covers only the response and end marker. Inputs are shifted by one token. Padding follows all targets. The training and test vocabulary split uses training words only.

| Stage evaluated immediately after training | Mean perplexity | Token accuracy | More revealing measure |
| --- | ---: | ---: | --- |
| Complete two-fact sentences | 2.65 | 63.2% | 0% exact full sequences from the start symbol |
| Reading question about two coloured kites | 1.38 | 82.2% | 64.4% correct first answer word |
| Unfamiliar reading question order | 2.26 | 69.7% | 47.6% correct first answer word |
| Fact-conditioned dialogue | 1.66 | 79.3% | 22.2% exact replies |
| Four held-out everyday prompts | 9.48 | 55.2% | 3 of 12 exact reference replies |

Perplexity is the exponential of mean cross-entropy per scored token within each seed, then averaged across seeds. These objectives score different token distributions. The end marker and repeated words make some tokens easy. The arbitrary first name of an unprompted sentence is intrinsically ambiguous. Exact reply match is especially limited for conversation, where multiple replies could be valid. The ten authored training dialogues and four held-out prompts are a smoke test. For *Can we go to the park?* seed 1 generated *we the park.* The full outputs and losses are in [the logs](runs/words/language-1.json).

Sequential training forgot earlier skills. After the chat stage the first reading word was correct 42.6% of the time and completion perplexity rose to 5.42. A second run rehearsed earlier examples in half of the later sampling pool at the same update count. Final reading first-word accuracy improved to 58.3% and completion perplexity to 2.12. Exact fact-conditioned replies fell from 22.2% to 18.1%. The mix changes the number of scored targets. [Full measurements](language.csv) include these counts, all checkpoints and cross-stage evaluations. This is far short of a useful open-ended conversation model.

## 6. Cost and numerical checks

Trials used float32 PyTorch 2.11.0+cu128 on one RTX 5090. Training used CUDA Graphs where supported in the pipeline, with eager GRU updates. Batch-one inference uses eager execution, four warmups and the median of three timed groups of ten complete eight-word sequences, with device synchronisation. Reported rates are medians across three seeds. The training clock includes minibatch preparation, graph setup and optimiser steps, excluding evaluation and checkpoint writes. Timings are sensitive to background work, launch overhead and run order.

| Model | Train input tokens/s | Inference tokens/s | Prompt ms | Peak allocated MiB | Training seconds, 3 seeds |
| --- | ---: | ---: | ---: | ---: | ---: |
| One rule | 748,575 | 3,291 | 2.43 | 24.7 | 2.47 |
| Three rules | 732,620 | 2,248 | 3.56 | 24.2 | 2.52 |
| Dual | 412,191 | 1,306 | 6.13 | 26.3 | 6.52 |
| GRU | 137,996 | 17,687 | 0.45 | 27.8 | 15.13 |
| Transformer, one layer | 2,030,725 | 14,874 | 0.54 | 20.8 | 0.92 |
| Transformer, two layers | 1,206,777 | 6,515 | 1.23 | 21.0 | 2.68 |

Peak is the maximum PyTorch training allocation over the seeds. It excludes driver memory and external allocations. Programmed controls have separate [CPU, snapshot size and read latency measurements](controls/README.md). There is no reliable energy or dollar estimate. The new trials used 23,439,360 input positions across 45 short fact runs and 1,689,600 language positions including padding across both schedules. Summed training time was about 108 seconds, excluding the independent NumPy pilot, evaluation, initialisation and packaging. No individual job approached a billion tokens.

Four seed-1 checkpoints are embedded as little-endian float32 arrays in [the browser export](web/weights.mjs). ZIPP's local WASM kernel computes the matrix products, with JavaScript implementing neighbourhoods, gating and state transitions. SoftN uses the same arrays with a portable JavaScript product. Against PyTorch, each backend matched all 960 final argmax decisions. Maximum absolute errors across both implementations were under $5.4\times10^{-7}$ for probabilities, $2.7\times10^{-6}$ for states and $1.1\times10^{-6}$ for rule weights. States and gates were compared at every tick of selected correction, delay, unknown-word and damage sequences. Only the 4×4 equal-size, four-neighbour models are exported. Browser timings are separate from the PyTorch rates.

## Interpretation

The strongest positive result is that an interrupted recurrent system can store enough information in learned cellular state to answer later questions. Rules and neighbourhoods affect a trained model's prediction, yet the simpler controls remain competitive. Position shuffling, unfamiliar syntax and the corner test challenge the claim that an evolving two-dimensional pattern is doing the essential work. A useful next comparison would keep input bandwidth, number of propagation ticks and readout size fixed while changing only the communication topology and reserving a new untouched combination split. The current evidence does not justify scaling the language budget.
