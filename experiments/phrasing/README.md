# Recall 2 · Can the same memory survive a change of wording?

In [Recall 1](../recall/README.md), adding “now” at the end of “What does Mira like?” dropped exact recall from 100% to zero. Recall 2 answered every one of those questions correctly. It also learned to retrieve a colour when the name follows it in a statement. A simple control that gives every word equal weight came close, which helps isolate what mattered.

Try the [Zipp demo](https://neuralautomata.com/experiments/recall/) or [SoftN app](https://neuralautomata.com/softn/#recall). Both include Recall 1 for comparison. The downloadable kit also contains `recall.softn`.

1. Enter “Teal is Mira’s favourite colour.”
2. Ask “Could you remind me which colour Mira likes best?”
3. Enter “Mira now prefers orange.” Start a new visit, then ask “What does Mira like now?”
4. Compare with the original model using the name, colour and wording controls. Teach the fact separately in each version.

The demo uses the first trained cellular checkpoint, seed 71. Teaching changes cell values while model weights stay fixed. Each question uses a temporary copy. Where local storage is available, each version in each player saves its own cells, damage mask and counters. The saved state omits the text of your sentences. Clear memory removes the current version’s saved state.

## What changed

[The model](shared.py) applies one shared neural rule twice to a token and its left neighbour. Recall 1 used that short window to choose where to write and read. Recall 2 also accumulates two weighted averages of the word embeddings in the current sentence. One learned scalar score per word controls its contribution to the key and another controls its contribution to the value.

* A full stop triggers a write. Sixteen sigmoid gates computed from the key blend the value into the top row of memory.
* A question mark triggers a read. A softmax over the same 16 column scores mixes bottom-row vectors. Their similarities to the vocabulary embeddings contribute to the local next-word prediction.
* Every token shifts the previous rows down one position. Each column has five cells of 48 numbers, so the earliest read of a new value is four tokens after the write. Punctuation and control markers clear the word accumulators.

The boundary rules are designed. Initial routing also favours giving the eight names distinct columns. The model learns the word scores and can change all trainable weights. Permuting words in a sentence preserves its two weighted averages up to rounding. The local prediction still depends on order. This design is useful when a sentence contains just one name and one colour. It offers no general way to bind several names to different colours within a sentence.

## How we compared the models

[The generator](dialogues.py) uses eight names, twelve colours and a total vocabulary of 79 tokens. Its first 32 token IDs match Recall 1. Training uses 32 statement forms and 24 question forms. We reserved 12 other forms of each kind, using words already present during training. Some include the known failure cases from Recall 1.

Each of five architectures trained with seeds 71, 83 and 97, giving 15 runs. Within a seed all models received the same 2,000 batches of 96 synthetic stories. A batch shares the wording at each sentence position, with independently sampled assignments across stories. Each story starts with eight facts and changes one to four people's preferences. The loss adds answer cross entropy to mean next-token cross entropy. [The training script](fit.py) uses AdamW, a peak learning rate of 0.004, 60 warm-up steps, cosine decay and gradient norm clipping at 1. We use the final weights.

**Mean percentage of correct answers across three training seeds**

| Model | Parameters | Original 50 tokens | “Now” at end | New facts and questions | New forms + 64 distractions |
|---|---:|---:|---:|---:|---:|
| Recall 2 | 13,199 | 100.00 | 100.00 | 100.00 | 100.00 |
| Transformer | 13,224 | 32.42 | 31.90 | 32.81 | 11.85 |
| GRU | 13,202 | 8.27 | 8.79 | 7.81 | 7.81 |
| Uniform word weights | 13,103 | 100.00 | 100.00 | 100.00 | 99.28 |
| Retrained short window | 13,936 | 97.33 | 25.59 | 29.43 | 9.96 |

The Transformer has two causal layers with two heads, rotary positions, width 24 and feed-forward width 49. The GRU uses 37-dimensional embeddings and 34 hidden units. The short-window control retrains the original recurrence with the larger vocabulary and varied wording. The [original frozen runs](../recall/stress.md) used a different training set and fewer parameters.

The two cellular models that pool a whole sentence performed similarly. The uniform control learned the embeddings and routing with no per-word attention scores. It missed 11 of 1,536 answers in the longest new condition. These comparisons suggest that grouping words by sentence was especially useful. The experiment changes several features together, including the write and read rules, so it cannot attribute all gains to one mechanism.

[The benchmark](benchmark.py) asks one question per story after two changes. Of 512 stories, 256 ask about an updated preference. Each model predicts the highest-scoring of all 79 tokens with the answer and suffix removed. Clearing history before the final question reduced Recall 2 to 6.12% on the new forms without distractions. Uniform guessing among twelve colours would average 8.33%.

[Measurements](measurements.csv) contain 14 conditions per checkpoint. The original length tests and five word-order variants reuse the earlier prompts. The six new conditions pair targets and previous values across wording and delay, using 32 batches of 16 stories and cycling question forms. `train_0` uses familiar phrasing on fresh stories. `new_facts_0` and `new_questions_0` change one side at a time. `both_0`, `both_16` and `both_64` use held-out forms throughout. The suffix counts extra statements about other people. Prompt lengths in these last three conditions span 77–100, 187–223 and 543–608 tokens respectively. Rates are fractions. The same stories recur across seeds.

**Getting the colour right is only part of the task.** On the longest new stories, mean full-sequence perplexity was 74.00 for Recall 2 and 34.61 for the GRU. Lower is better. The GRU predicted the overall text better despite often missing the answer. Parameter counts also leave different state capacities, structural hints and computation costs. The shared training schedule may favour some models.

[Costs](costs.csv) use the first prompt of five conditions. For the 576-token example from `both_64`, Recall 2 retained 16,136 bytes, the Transformer 221,184 and the GRU 136. Mean latencies were 0.128, 0.456 and 0.067 ms per token respectively. Each seed contributes the median of five warm CPU runs with a single thread and one stream. Peak tensor storage is measured separately at operator boundaries. It excludes model weights, buffers, inputs, allocator overhead and internal workspaces. Timings depend on the machine. See [protocol.json](protocol.json).

## What happens after damage?

[The repair test](robustness.py) clears short context and erases cells once before the last visit. The original 512 stories and masks match Recall 1. The separate wording set uses 32 batches of 16 from seed 270314, sampling all twelve held-out fact forms and eleven of twelve question forms. Each question starts with the same damaged state across repair policies.

| Half the cells erased at random | No repair | Full repair | Confidence-based retries |
|---|---:|---:|---:|
| Recall 2 on original wording | 50.59% | 85.03% | 85.03% |
| Recall 2 on held-out wording | 53.91% | 86.85% | 86.85% |

Full repair copies from a surviving adjacent row in the same column, preferring the newer donor, for at most four rounds. Removing entire columns left recall at 48.44% on held-out wording because no donor survived in a missing column.

On the original stories, Recall 1 reached 91.54% after repair. Recall 2 writes at the full stop, one token later. The newest update has just one copy when damage strikes. On held-out wording after repair, the model recalled 96.54% of first changes and 52.07% of last changes. Among all changed targets, the stale answer rate rose from 2.73% before repair to 20.70% afterwards.

A hand-written retry rule asks again after each copy round until a token scores at least 90%, four rounds finish or no more cells can be filled. On the held-out half-loss test it used 0.85 copying rounds on average, compared with 3.61 for full repair. It required 1.85 question passes instead of one and returned 159 confident errors across 1,536 probes. See [all 180 rows](robustness.csv).

## Reproduce the runs

Run from the extracted kit or repository root. Keep `experiments/phrasing`, `experiments/recall` and `zipp` together. The original run used Python 3.11.6, NumPy 2.4.3 and PyTorch 2.11.0 with CUDA for scoring. CPU replay is available by changing `--device cuda` to `--device cpu`. Numerical and timing differences are possible.

```sh
python -m pip install numpy==2.4.3 torch==2.11.0
python -B experiments/phrasing/checkpoints.py --restore runs
python -B experiments/phrasing/benchmark.py --runs runs --out replay --device cuda
python -B experiments/phrasing/robustness.py --runs runs --out replay
python -B experiments/phrasing/export.py --runs runs --out replay
```

The numeric archive contains 15 sets of weights plus training metadata and traces. Restoration writes local PyTorch files. Compare the outputs in `replay/` with the supplied CSV, JSON and browser weights. To train again, run `python -B experiments/phrasing/fit.py --out trained` and use `--runs trained` above. The optional `checkpoints.py --pack trained` replaces the supplied archive in your copy.

Node.js 24 runs the following checks against the supplied browser export.

```sh
node experiments/phrasing/test.mjs
node experiments/phrasing/input-test.mjs
node experiments/phrasing/probe.mjs
```

The first checks 272 token predictions against PyTorch on Zipp WebAssembly, Zipp CPU JavaScript and portable JavaScript. The parser test checks 4,512 phrase variants. [The portable probe](probes.csv) rotates twelve held-out statement and question pairings across 96 name–colour combinations. Seed 71 answered 1,152 of 1,152 initial questions correctly and all 1,152 again after a rewrite. Use `probe.mjs --write` to refresh that CSV after intentionally changing the export.

[The input guard](input.mjs) normalises spelling, case and apostrophes, recognises statements or questions, and checks for one known name and at most one known colour. It sends the words in their original order to the model. The benchmark uses generated tokens directly. The task is limited to positive preferences in a small vocabulary. It does not establish understanding of negation, unfamiliar names, multiple clauses, arbitrary text or open-ended dialogue.
