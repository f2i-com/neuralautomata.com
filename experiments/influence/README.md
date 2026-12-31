# Cue trace

A marked input contains one of four symbols. How much does that symbol change a prediction 63 positions away? The experiment changes only its value. All routes, weights and other inputs stay fixed within each pair.

Try distance 58 with **Top four**. On the third step the last position gives the marked cell zero attention. Follow the heatmap for another seven steps. The output can still change, because intermediate cells can carry information from earlier communication rounds.

## What we measured

[The CSV](measurements.csv) records every distance from 21 through 63, each of three communication modes and four observation steps. Here are selected results after ten steps. TV is mean total variation between the two predicted distributions. Exact retrieval counts a prediction as correct when the highest probability belongs to that sequence’s marked symbol.

| Distance | One-based position | Mode | Direct weight | Mean TV | Exact retrieval | Pairs with both correct |
| ---: | ---: | --- | ---: | ---: | ---: | ---: |
| 21 | 43 | Full prefix | 73.32% | 99.98% | 512/512 | 256/256 |
| 21 | 43 | Top four | 91.28% | 99.98% | 512/512 | 256/256 |
| 58 | 6 | Full prefix | 6.29% | 88.25% | 415/512 | 171/256 |
| 58 | 6 | Top four | 0% | 49.54% | 247/512 | 60/256 |
| 63 | 1 | Full prefix | 3.91% | 75.47% | 356/512 | 125/256 |
| 63 | 1 | Top four | 0% | 4.36% | 147/512 | 2/256 |
| 63 | 1 | Local only | 0% | 0% | 133/512 | 0/256 |

At distance 63 with full communication the mean TV rose from zero on step 2 to 13.83% on step 3, 47.80% on step 6 and 75.47% on step 10. At the same distance with only local updates, neither prediction in a pair could depend on the marked symbol after ten steps. A guess can still be correct. Chance accuracy for a uniform four-symbol cue is 25%.

## Experimental design

* **Inputs.** Each pair contains two length-64 sequences over A, B, C and D. A seeded generator creates the background and two distinct random cue values. Only the marked position differs. The final 21 tokens are always identical. We generated 256 held-out pairs with seeds 10001–10256, reusing the same backgrounds and ordered cue pairs across all three modes and 43 distances. They are paired observations, so totals across conditions should not be treated as independent samples.
* **Local state.** Each cell starts with its own four-dimensional one-hot token. Every update concatenates the fixed token, its current hidden state and the preceding two hidden states, padding the left boundary with zeros. One shared learned affine map takes the 16 numbers to four, followed by tanh. All cells update synchronously. The output head is a shared affine map from the four hidden values to four logits, followed by a softmax.
* **Communication.** After local updates 3, 6 and 9, each cell can replace its state with a weighted mean of the updated states at or before it. The score for a source is a learned bonus for the marked position minus a fixed 0.1 per position of distance from the receiver. Subtracting the same constant from all scores leaves the softmax unchanged, so the implementation uses the source index divided by ten plus the bonus. The mark is known and the scores are independent of symbol values. No future sites can contribute.
* **Modes.** Local only skips those prefix reads. Full prefix normalises all allowed scores. Top four first selects the four highest scores, or fewer near the left boundary, and normalises only the selected set. The learned bonus is 5.44976. At distance 58, the four most recent positions outrank the marked cell for the first time at the final readout. That is why direct weight falls abruptly to zero.
* **Outputs.** The TV at a cell is half the sum of absolute differences in its four predicted probabilities. Zero means the distributions match. One means they have disjoint support. Each heatmap row shows the 64 TV values after the corresponding update, including any scheduled read. Row zero applies the same head to the initial one-hot states. The CSV reports only the last cell. It includes TV standard error across the 256 pairs, the count of pairs changing predicted class, the number of individual symbols recovered, the fraction recovered and the number of pairs where both symbols were recovered. The direct weight refers to the most recent prefix read, or zero before the first read.
* **Training.** [The PyTorch script](train.py) uses seed 318, 700 Adam updates at learning rate 0.025 and batches of 128 independently generated sequences. It trains only with full prefix communication, at distances 1–42. The loss averages cross-entropy at the last cell on steps 3, 6 and 10 and adds 0.003 times the squared marker bonus. There are 89 learned parameters. The same [checkpoint](checkpoint.mjs) serves every evaluation. Test distances 43–63 lie beyond the training range.

## How to interpret the result

The controls measure the effect of restricting a model trained with full communication. Separate training for each routing rule could lead to different results. The fixed preference for recent positions is part of this design and limits access to distant cues. The model already knows where the mark is. This experiment measures copying a symbol, with no requirement to infer its location or understand language.

The distinction between available routes and observed effects echoes [Luo and colleagues’ study of effective receptive fields](https://arxiv.org/abs/1701.04128). The marked-symbol intervention also gives a concrete way to compare a direct attention weight with a prediction change, a distinction explored in [Jain and Wallace’s work on attention](https://aclanthology.org/N19-1357/). Those papers study different models and tasks.

## Reproduce

From the repository root, run the following with Node.js 22 or newer.

```sh
node experiments/influence/test.mjs
node experiments/influence/measure.mjs --check
```

The first command checks every tested prefix against an independent sort, verifies the local propagation bound and compares ZIPP WebAssembly, ZIPP CPU JavaScript and portable JavaScript with held-out PyTorch predictions. The second repeats all 33,024 paired runs on ZIPP WebAssembly and compares every summary row with the CSV.

To train again, run `python experiments/influence/train.py` with PyTorch installed. This overwrites the checkpoint and [PyTorch reference](reference.json). The original used PyTorch 2.11.0+cu128 and CUDA. Other hardware may produce different weights. Run the tests again and then use `node experiments/influence/measure.mjs` to intentionally regenerate the CSV.

The browser prepares ZIPP graphs for the trained local transitions, batched prefix mixing and output projection. JavaScript constructs the context windows, selects the prefix weights and calculates probabilities and comparisons. The SoftN edition executes the equivalent operations live inside its ZIPP guest with the same checkpoint. Neither edition needs a network call for inference.
