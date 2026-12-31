# Recall · a cellular word model with persistent memory

Can the model keep a fact, replace it, then retrieve the newest value after a gap? Try teaching Mira a colour in the [web demo](https://neuralautomata.com/experiments/recall/), reopening it and asking what she likes. The [SoftN player](https://neuralautomata.com/softn/#recall) runs the portable version. The kit also contains `recall.softn`.

Both players use frozen cellular weights from seed 71, the first training seed. A write changes the numerical cell contents. Each question runs on a temporary copy so that a second question cannot accidentally teach another fact. The interactive version clears short context on a new visit, a reload or damage and uses local device storage where available. The benchmark below uses complete conversations with explicit visit markers and no interactive resets.

## Reproduce the measurements

Run these commands from the extracted kit or repository root, with `experiments/` and `zipp/` beside each other. Use a fresh output directory. The recorded evaluation used Python 3.11.6, NumPy 2.4.3 and PyTorch 2.11.0 on Windows. CPU PyTorch suffices to replay the checkpoints.

```sh
python -m pip install numpy==2.4.3 torch==2.11.0
python -B experiments/recall/checkpoints.py --restore runs
python -B experiments/recall/evaluate.py --runs runs --out replay
python -B experiments/recall/stress.py --runs runs --measurements replay/measurements.csv --out replay
python -B experiments/recall/lesions.py --runs runs --out replay
python -B experiments/recall/adaptive.py --runs runs --lesions replay/lesions.csv --out replay
```

Compare the files in `replay/` with those in `experiments/recall/`.

- `measurements.csv` has one row per model, training seed and prompt length. Rates are fractions.
- `results.json` gives the protocol, hardware, training settings and per-condition summaries. Minima and maxima span three training seeds.
- `stress.csv` compares the original 50-token probes with five changes to word order or spacing. See [word order results](stress.md) for the full comparison.
- `adaptive.csv` compares early stopping against zero and full repair. See [stopping tests](adaptive.md). The 90% threshold is an inference rule, with no retraining.
- `lesions.csv` gives one row per cellular seed, damage pattern, amount and repair limit.

The kit stores `checkpoints.npz` as numeric arrays and a JSON metadata string. Restoration reads it with `allow_pickle=False` and writes local PyTorch files. Each includes a trace of step, training batch next-word loss, answer loss and validation accuracy. Checkpoints contain the final weights and training settings. Restart training from scratch with the following command if desired.

```sh
python -B experiments/recall/train.py --out trained
```

Training uses CUDA when available. Pass `--device cpu` to choose CPU training. Replace `--runs runs` with `--runs trained` to score those runs. Hardware and libraries can affect training and timings. To create a new distribution in your own copy, `python -B experiments/recall/checkpoints.py --pack trained` replaces the supplied archive.

### Verify the browser model

Node.js 24 runs these checks with the included Zipp runtime. The export command regenerates the browser weights and reference traces in a separate directory for comparison with the supplied `weights.mjs` and `fixtures.json`. The tests use the supplied files unless you replace them in your copy.

```sh
python -B experiments/recall/export.py --runs runs --out replay
node experiments/recall/test.mjs
node experiments/recall/repair-test.mjs
```

The first test compares 154 token steps against PyTorch in Zipp WebAssembly, Zipp CPU JavaScript and portable JavaScript. It also checks snapshot isolation, delayed reads and resets. The second tests damage masks, every five-cell pattern, repair priorities and stopping conditions.

## What the models see

`dialogue.py` generates stories from 32 tokens with eight names, twelve colours, two statement verbs, two question verbs, punctuation and control words. Each story gives all eight people a random preference in random order. A second visit changes distinct people's colours. A final visit asks about one name. The following fragment shows a replacement.

```text
Mira likes teal . … <visit> Now Mira prefers orange . … <visit> What does Mira like ?
```

The correct next token is `orange`. Half the probes target a changed fact and half target an untouched fact. No outside text, previous story or personal data enters the stream.

For each of seeds 71, 83 and 97, every model receives the same 2,000 batches of 96 stories. NumPy seeds are 90000 plus the training seed. Each batch has one to four changes, giving prompts of 45 to 60 tokens through the question mark. Validation uses 256 stories from seed 52122. The saved model always comes from the final step.

Training adds mean next-token cross entropy over the whole story to a separate cross entropy at the question mark. The answer gets extra weight. There are no bank labels or routing balance penalties in these runs. AdamW uses weight decay 0.01 and gradient norm clipping at 1. The learning rate is 0.004 times a 60-step linear warm-up factor times a cosine multiplier that falls from 1 to 0.1.

## Architectures and controls

- **Cellular, 9,377 parameters.** Two applications of a shared tanh layer mix a 48-dimensional vector with its left neighbour. Sixteen sigmoid gates blend the current token embedding into the first row of 16 memory columns. Previous rows shift one cell down at every token. Four shifts later a write can reach the fifth row. A softmax mixes the last row across columns plus a zero option. The model adds similarities between that mixture and each token embedding to the local prediction.
- **Transformer, 9,380 parameters.** Two causal layers of width 20 with two heads, rotary positions, RMS normalization and 60-unit GELU feed-forward layers. Online inference caches keys and values.
- **GRU, 9,376 parameters.** A 39-dimensional embedding, one recurrent layer with 32 hidden units and a layer-normalized readout.
- **Offset Transformer, 9,380 parameters.** One head in layer one gets a fixed +6 attention score for the token two places back.
- **Neutral cellular, 9,377 parameters.** The same cellular relay with random initial routing vectors shared between corresponding reads and writes.

The main cellular model has a strong advantage built into its initial weights. Its shared layer initially favours passing the previous token along. Initial read and write vectors for column `s` are sums of the orthogonal embeddings at indices `s` and `s + 16`. The eight names start in distinct columns. In both statements and questions the name is exactly two places before the colour or the question mark. All weights train, and the controls show how much this alignment matters. Equal parameter counts leave different state capacities, computation costs and structural assumptions.

## Held-out tests and interpretation

Seed 55811 supplies 512 paired stories with two changes. Every model and training seed receives the same 512 stories at each length. Extra statements about other people add 0, 64 or 256 tokens before the final visit. Question wording, answers and the shorter distractor prefix stay fixed. The longer prompts test both length and a change of grammar. Their extra statements omit the word `Now` that always introduces post-visit changes during training.

Start with empty state once per story, carry it through visits and take the highest-scoring token among all 32 after `?`. The cold condition starts fresh at the last visit and sees just the six question tokens. Stale rate counts old answers among changed probes. A separate teacher-forced pass checks the answer logits and measures next-token loss from the first target through `<end>`. Perplexity is the exponential of that mean loss. Each table entry averages the three seeds on the same examples.

| Model | Recall at 50 tokens | At 114 | At 306 | Perplexity at 306 |
| --- | ---: | ---: | ---: | ---: |
| Cellular | 100% | 100% | 100% | 117.61 |
| Transformer | 32.68% | 13.67% | 12.30% | 40.49 |
| GRU | 30.53% | 10.29% | 8.07% | 37.04 |
| Offset Transformer | 78.39% | 35.16% | 9.70% | 23.20 |
| Neutral cellular | 48.89% | 14.32% | 8.53% | 77.27 |

Perfect recall coexists with poor prediction of the longer stories as a whole. A model that assigns very low probabilities to actual words can have perplexity above the vocabulary size. These results apply to this small synthetic grammar and training budget. They give no evidence of general conversational ability or unlimited retention.

Timing uses batch one, a single CPU thread and float32. Each seed contributes the median of five full passes after a warm-up on the first prompt, divided by prompt length. Timing includes allocation, Python calls and output projection. The Transformer reserves a cache for the known prompt length. Retained tensor storage is 15,744 bytes for cellular, 128 for GRU and 320 per prompt token for the Transformer. A separate pass measures peak live tensor storage visible at PyTorch operator boundaries. These figures exclude parameters, buffers, input, Python objects, allocator overhead and opaque workspaces. Device storage for the demo is a separate cost.

## Moving a single word

`stress.py` keeps each target and its colour fixed. Inserting `Now` before `What` in the question preserves the name's distance from the question mark. Every cellular seed scores 100%. Placing the same extra word just before `?` instead moves the name outside the local window. Accuracy falls to zero and every prediction is a statement verb. Moving `Now` from before to after the name in only the two replacement statements yields 50% accuracy. All unchanged answers are correct, while all updated answers revert to the old colour. These tests expose how strongly the model depends on the exact phrasing.

## What repair can recover

`lesions.py` uses a separate 512 stories from seed 270314. At the last visit it clears both short-context vectors, then erases scattered cells or complete columns. Each story has its own seeded shuffle, shared across cellular training seeds and damage levels. This is one-time loss. The sequential seeds produce uneven coverage across banks. In the 50% whole-bank condition individual columns were removed between 178 and 309 times out of 512. By the end of the six query tokens only the original top row can have carried the initial facts forward unless repair copied older cells upward first. A designed local rule copies from a surviving adjacent row in the same column, preferring the newer row in a tie. It runs synchronously for up to four rounds and stops when no more cells can be filled.

At 50% scattered loss, mean recall rises from 50.85% to 91.54%. At 50% whole-column loss it stays at 51.30% because a column without a donor cannot recover. Copies can carry an older value. With 50% scattered loss, repair increases the stale rate among changed probes from 3.39% to 11.46%. The first update has had six shifts to spread and the last update just one. After repair the corresponding recall rates are 97.38% and 74.42%. Counting filled cells alone would miss this difference.
