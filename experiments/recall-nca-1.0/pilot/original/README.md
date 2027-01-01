# Two-grid colour recall pilot

Can a learned local rule use two stored facts to answer a question at the opposite corner of a 4 × 4 grid? Sometimes. On this small task both models could do it, but the results varied considerably across training seeds. A dictionary with an exact name lookup solves the task perfectly. This is a test of information flow and binding, not evidence of superiority over ordinary storage or a transformer.

## Try it

Use Python 3.10+ with NumPy (tested with 2.3.5) and Node.js 22+ for the Recall replay. From the extracted folder run the following commands.

```sh
cd replay
python try.py Will red Bill gold Will
python try.py Will red Bill gold Bill
python verify.py
```

The first two commands run all 20 saved models with direct input. Pick two different names from Will, Bill, Maya, Tess, Luca and Noor. Choose colours from red, blue, green and gold. Each line shows the prediction and the four probabilities. The final command uses the actual Recall grid, verifies both branches of the training gradients by directional finite differences, replays the saved weights and prints counts for every seed. The recorded output is in results.txt. No server or GPU is needed.

To retrain a single model, run `python trial.py 3 12 1 2400` in a working copy of replay. This replaces the corresponding weights and predictions. The arguments are rule count, cell width, seed and steps. For the one-rule model use `1 22 1 2400`. Vary seed from 1 to 10. Training can differ across NumPy builds. The reference weights are included for replication.

## What ran

1. The unmodified Recall grid in replay/grid.mjs receives two fictional names with a 'likes' relation. The first colour is corrected. Sleep, serialisation and restore run on each of 120 test contexts. Both entries are read back before either question is selected. This tests the low-level store, outside the Recall chat interface, field validation and approval workflow.
2. Both facts are replayed in order as six tokens. The query is a name followed by “likes”. Only the top-left cell receives one token per tick. Seven blank ticks follow. A cell sees only itself and its four orthogonal neighbours at the preceding tick, with zero padding. The same learned weights apply at every location and time. A single rule uses tanh. Three rules use a local softmax to mix three tanh proposals. Cells retain 25% of the previous state and take 75% of the new proposal. A linear readout at the bottom right predicts one of four colours. The answer label never enters the grid.
3. Training uses direct synthetic examples, cross-entropy, backpropagation through 15 ticks and Adam. There is no transformer, graph, full-language training or learned update to the persistent store. The JavaScript bridge converts the stored facts back to tokens. Only the four-by-four processor is an NCA. Verification checks the replay and direct inputs match exactly, so this does not measure an advantage of Recall over a dictionary.
4. Generate all 960 ordered cases with six names, two distinct people, four colours chosen independently and two query choices. Reserve the 240 cases where the sum of the two name indices and two colour indices is divisible by four. This is a fixed, balanced combination split with known words and a shared template. It does not test unseen vocabulary. Swapped questions stay in the same split. Rerunning a seed reuses the same cases.

## Results of the storage replay

| Model | Parameters | Mean accuracy | Median | Range | Both questions correct when colours differ |
|---|---:|---:|---:|---:|---:|
| One rule | 2,750 | 69.6% | 70.0% | 25.0–92.5% | 35.5% |
| Three rules | 2,817 | 76.1% | 72.7% | 60.4–93.8% | 42.8% |

The last column averages paired success over 96 different-colour contexts per seed. On individual different-colour probes the means were 64.1% and 70.2%. With no fact tokens or no neighbour exchange both systems score 25%. Always using the last colour scores 60% on this split. The single-rule seed 5 collapsed to chance. The three-rule model beat one rule on only 4 of 10 matched seeds, tied once and lost five times. Widths differ and compute is not exactly matched. Treat the mean difference as exploratory.

## Early trials and next experiment

The root trial.py and more/trial.py are the initial name-pair holdouts with four and seven blank ticks respectively, trained for 750 steps across three seeds. The initial trial scored 62.5% for both architectures, matching a last-colour shortcut. On the 144 different-colour probes every seed got 72 right. Seven blank ticks gave 71–105 right for one rule and 75–78 for three. More time alone did not reliably solve binding. The replay trial also changed the split and training length, so gains cannot be attributed to storage. These exploratory splits overlap and are not independent confirmation.

Next, keep the split and training budget fixed, compare multiple seeds on fresh names and longer distractors, and test whether a trained slow local rule can improve retrieval following damage at matched replication. Keep consent, corrections and deletion explicit. Score both questions after swapping the two colours. Compare with a dictionary and a tiny transformer before making language claims.

## Source

Recall grid from [f2i-com/neuralautomata.com](https://github.com/f2i-com/neuralautomata.com/blob/68fa36bc318a7804dca211a986cd08a5398b2725/experiments/recall-conversation/memory/grid.mjs). Its Apache 2.0 licence is included as replay/LICENSE. The pilot uses a separate local copy. It makes no changes to the source repository.
