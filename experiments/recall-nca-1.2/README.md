# Recall NCA 1.2 · Unfamiliar name pairs

[Run online](https://neuralautomata.com/experiments/recall-nca-one-two/) · [Standalone HTML](viewer/Recall%20NCA%201.2.html) · [Results](verified.csv) · [Per-pair evidence](verified.json) · [Reproduce](REPRODUCE.md) · [Published 1.1](https://neuralautomata.com/experiments/recall-nca-one-one/)

**The new model solved the two-fact test for all 15 unfamiliar pairings.** It answered 960 out of 960 held-out questions per seed, over five separately trained models. The result repeated across three seeds. It also passed every check that required the answer to change when the question or the colour assignment changed. A third fact still causes frequent errors.

![The 1.1 and 1.2 predictions for the same unseen pair](viewer/preview.png)

## Try it

Will likes red. Bill likes blue. Ask about Will, then Bill. Use **Check all swaps** to try both questions with both colour assignments and both orders. In the right-hand model selector, choose **Unequal codes** for the strongest test. Step to tick 12 and change the question. Neither distant reader can respond yet. At tick 13 the first effect of the query can arrive. Cutting the links removes every input-dependent prediction.

The viewer runs 15 trained checkpoints offline, five per architecture. It chooses the seed-1 model whose training data omitted the selected pair. That choice is for evaluating a held-out example. No routing by pair is used inside a trained model. The full study below uses three seeds and includes models outside the viewer.

## Why change the name representation?

In 1.1 the model could memorise the behaviour of particular pairs. On the original split withholding Will/Bill, Maya/Tess and Luca/Noor it learned the training questions perfectly but achieved only 62.3% on those unfamiliar combinations. Always choosing the first colour already earns 62.5%, because the two colours match a quarter of the time. The three new baseline runs on this split reproduced the original 1.1 weight tensors exactly.

In 1.2 each name has a fixed eight-bit identifier. Eight copies of the same local rule process the sentence in parallel. Each sees just one bit of every name, plus the complete sequence of colour and verb tokens. The same bit position is used throughout the episode. Identical bits make the two people indistinguishable in a copy. Different bits allow the rule to learn which colour belongs to the person queried. Averaging the four final colour scores across copies lets distinguishing bits contribute to the decision.

The identifier design, sharing of weights, direction of communication and averaging of logits are built in. The evolution of the states, storage of the facts and conversion into colour scores are learned from the final answer alone. No equality flag, name position, fact table, attention layer, answer-dependent routing or direct input to the reader is supplied. This is an engineered bias toward comparing identities. It does not show that a generic grid will discover that bias on its own.

### Cellular update

Each copy uses the unchanged [1.1 cell](corner.py). One word enters the top-left cell per tick. On each 4×4 grid a cell receives the previous tick's mean from the north and west, counting only neighbours that exist. The input corner has zero incoming messages. With A denoting that operator, F and M the 19-channel processing and slow fields, S the eight-channel signal and E the current local token embedding, the step is

~~~text
X     = E + A S
S'    = X + 0.125 tanh(Wsend [X,F])
F'    = update(F, [F, A F, X, M], 1)
M'    = update(M, [M, A M, X, F'], 0.5)
update(h,u,r) = h + r sigmoid(Wg u + bg) ⊙ (tanh(Wv u + bv) − h)
~~~

Fast and slow fields have their own weights. All copies share both sets. Eight tokens and seven silent ticks give a final prediction at tick 15. Only the lower-right F and M enter each linear classifier. The averaged logits go through one softmax. State resets at the beginning of every example. The grid must communicate, but equal-distance cells in this directed layout can evolve identically. These tests do not establish a need for two spatial dimensions.

## Held-out pair results

Every fold excludes a different set of three unordered pairs. Each name still appears in training with four other people. Training uses all 768 permitted questions. Testing covers the other 192, including both people as the query, both fact orders, all 16 assignments of four colours and cases with matching colours. Over the five folds, each of the 15 unordered pairs is tested exactly once per seed. Each model was trained from scratch for 1,200 steps of 64 examples.

| Model | Parameters | Accuracy | Both questions | All eight | Lowest pair | Cut links |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.1 learned name vectors | 5,476 | 67.19% | 14.91% | 12.96% | 54.69% | 25% |
| Dense, fixed equal-distance codes | 5,428 | 66.15% | 14.54% | 8.52% | 53.13% | 25% |
| Shared bits, equal distance | 5,444 | 100% | 100% | 100% | 100% | 25% |
| Shared bits, varied distance | 5,444 | 100% | 100% | 100% | 100% | 25% |
| Shared bits, unequal codes | 5,444 | 100% | 100% | 100% | 100% | 25% |

**Both questions** requires both answers on a distinct-colour context. **All eight** requires every answer across both questions, both colour assignments and both orders. Each architecture has 270 such groups over three seeds. **Lowest pair** is the minimum score over 45 pair-by-seed trials, 64 questions each. Each score averages 15 checkpoints with equal test sizes. The folds share training examples. The three seeds reuse the same splits.

The dense control maps names directly to the same eight equal-distance bits encoded as ±1, then mixes all dimensions in one grid. Fixed codes alone did little. The shared approach has a similar number of parameters but uses eight times as many grid states and cell updates per sentence. The parameter and training-example budgets are comparable. The compute budgets differ.

### Does the symmetry give away the test?

For a two-name episode, columns fall into four groups according to the two bits they carry, 00, 01, 10 and 11. A permutation of columns cannot change the averaged scores. All pairs of the balanced Walsh codes have counts (2,2,2,2), so every test pair in the first shared model is equivalent to a training pair under this symmetry. It is a useful inductive bias and a weak test of extrapolation.

The varied-distance experiment uses six fixed four-of-eight codes. Its 15 pairs split evenly over distances 2, 4 and 6. All three types still occur in each training set. The follow-up **Unequal codes** experiment uses identifiers with different numbers of ones and different overlaps. All 15 pairs have distinct four-count patterns even after exchanging names. Each held-out combination is therefore new under the model's symmetry. This model also scored 100%.

[Independent verification](verify.py) checks the training multiset, the 45 held-out pair-by-seed compositions for each shared model, the causal arrival time of the question and agreement with the saved CPU and GPU results. A vertical wall through the middle of the grid reduced every model to 25%, as did removing all communication.

## Unseen identifiers

With six training codes excluded, 250 possible eight-bit codes remain. For each trained checkpoint, [the exhaustive test](codes_audit.py) replaces both names with two previously unused codes and keeps their assignments consistent within the prompt. It scores every unordered pair of those 250 codes, both orders, every colour assignment and both questions. These are synthetic identifiers, not spellings or new words inferred from context.

| Name encoding used during training | Two novel codes, 31,125 pairs | Only one bit differs | All eight on two novel codes |
| --- | ---: | ---: | ---: |
| Equal distance | 93.72% | 70.06% | 71.81% |
| Varied distance | 95.38% | 76.12% | 81.17% |
| Unequal codes | **99.70%** | **90.95%** | **98.60%** |

The unequal model got all 64 questions right on 96.81% of these pair-by-checkpoint cases. The worst individual pair scored just 54.69%. Collapsing two names onto the same code gave zero complete eight-answer groups. The 31,125 pairs represent only 86 distinct column compositions up to order. The calculation reuses the four possible binary histories, verified against 43,200 direct model predictions. [Breakdown by distance](code_distance.csv).

## What survived a delay?

The immediate models were sensitive to untrained interruptions. Clearing processing and signals after six blank ticks reduced the equal-distance model to 65.62% and the unequal model to 52.19%. Separate models trained with gradually increasing waits and occasional full processing resets retained the facts in the slow field. The memory experiments used the same held-out folds and seeds.

| Delayed model | Erase fast at 6 ticks | At 12 | At 24 | Erase all at 6 | Follow swapped memory |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1.1 | 67.08% | 66.81% | 62.12% | 25.00% | 56.39% |
| Equal distance | 100.00% | 95.62% | 80.42% | 25.00% | 100.00% |
| Varied distance | 100.00% | 93.54% | 73.89% | 25.00% | 100.00% |
| Unequal codes | 100.00% | 96.08% | 83.12% | 25.00% | 100.00% |

For each delay, the intervention clears the fast field and travelling signals in every copy immediately before the question. Erasing all fields leaves only chance performance. The final column uses different-colour facts and replaces all slow cells with those from the same names and reversed colour assignment at six ticks. Following the donor assignment shows the answer depends on the content of the retained state. This is memory within a single episode.

## Where it breaks

The [three-person test](stress.py) adds one person to a held-out pair and uses three different colours. Testing covers every third person, every fact order, every distinct assignment and each query, 5,184 questions per checkpoint. The two-fact networks received no additional training. The equal-distance model reached **52.87%**, the varied model **52.09%** and the unequal model **47.63%**. The 1.1 baseline reached 39.69%. The unequal model answered only 3.29% of complete three-question sets correctly and favoured the final fact.

The two-fact binding result is reproducible for this exact grammar. The three-fact test changes both capacity demands and timing, so it cannot identify the cause of that failure on its own. The next comparison should vary the number of people during training and hold out complete triples, with a timing-matched two-person control. More varied language, corrections and long-term conversation remain open.

[Run and reproduce](REPRODUCE.md) · [All stress tests](stress.csv) · [Viewer guide](viewer/README.md)
