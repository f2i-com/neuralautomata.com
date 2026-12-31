# Reading a short story with a recurrent language model

A single neural reader receives a chronological sequence of statements, an optional supplied record and a question. It predicts one word at a time. The reader runs locally and never changes the underlying memory. A stored record can help it answer after a clue has left the story. A stale record can also mislead it.

```js
import {answer, params} from './model.mjs';

const story = [
  {subject:'Mira', relation:'city', value:'Perth'},
  {subject:'Leo', relation:'instrument', value:'cello'}
];
const run = answer({story, subject:'Mira', relation:'city', record:null, wording:0});
console.log(run.text);       // Mira’s city is Perth.
console.log(run.tokens);     // ["@s0", "'s", "city", "is", "@v0", ".", "<end>"]
console.log(params);         // 65516
```

## Input and outputs

The caller supplies extracted facts with six possible relations, **city**, **job**, **instrument**, **pet**, **hobby** and **friend**. It also supplies the question as a subject and relation. Any supplied record has the same three fields as a story item. The model does not extract facts from arbitrary prose. It never receives an indication of the question while encoding the story.

- The formatter retains the latest 12 complete statements, including repetitions and corrections. An optional external record is a separate sentence. It appends the question last.
- Each call assigns separate subject and value slots, in order of first mention within the retained statements, then the record and question. Comparisons use trimmed, lowercased NFC spellings. The display uses the first spelling. The same text can occupy a subject slot and a value slot. A value slot in one call need not have the same meaning in another.
- The [English forms](english.json) have three reserved schedules. Choose 0 for a statement with a pronoun, 1 for a value-first statement or 2 for a short dialogue. Each schedule also has a reserved question. The complete statement and question templates are absent from the corresponding training families. Words, slots, relation classes and answer constructions are familiar.
- The returned `prompt` is the token sequence, including markers. `ends` lists the sentence boundaries. `attention` is ordered from oldest retained sentence to newest, followed by the supplied record when present and finally the question. The last position allows the network to attend to the query itself for an unknown answer. Attention alone cannot prove why a prediction was made.
- `tokens` and `scores` contain all predicted tokens through the end token or the nine-token limit, and their next-token probabilities. `text` renders the raw prediction, including errors. `value` resolves the first available predicted value slot, or returns null. A missing slot stays visible in the text. The caller should check the full sentence and the current record before displaying an authoritative answer. Use plain text rendering for all user data.

## What is learned

The [training script](train.py) builds 50,000 synthetic episodes, each containing one to six distinct subject-field keys. It permutes training slot labels in 65% of episodes so that slots beyond six receive training signals. The remaining episodes use first-mention order. The names and values in the tests never appear as training words.

Before supplying a record, the question targets an included key with probability 0.71. A matching record is supplied with probability 0.40, including cases where it is the only evidence. With probability 0.17 the generator tries to supply a different recorded key. Otherwise the reader uses the story alone. Absent keys are trained with “I don’t know.” The trainer never supplies a stale record or writes two different values for the same key. These are deliberately harder evaluation conditions.

The model has 65,516 trainable parameters. A 40-dimensional word embedding feeds a single 72-unit GRU. Its state persists through every token, including dialogue turns, and resets between calls. Each sentence representation concatenates the final recurrent state with the sum of its learned word embeddings. This second path offers a word-order-insensitive clue. A learned 48-dimensional query and key projection produces dot-product attention over completed sentences and the question. A nonlinear projection combines the weighted representation with the question state. The GRU continues through the answer, predicting the next token from a 76-word vocabulary including 14 subject and 13 value tokens.

Training uses next-token cross entropy plus 0.35 times the cross entropy on the supporting sentence index. The auxiliary label points at the correct supplied record when available, the supporting story sentence otherwise, or the question for a missing fact. At inference no supporting index or key comparison selects a sentence. The [JavaScript model](model.mjs) predicts freely, feeding its previous token back into the GRU and choosing the most likely next token. It can produce a malformed answer or select a wrong slot.

AdamW runs for 3,000 steps with batches of 192, gradient clipping at 1 and a cosine schedule from 0.004 to 0.00018. The printed development score uses the correct answer prefix at each step on 512 generated examples with training-style wording. Its purpose is to monitor optimisation. The evaluations below use free-running generation.

## Implementation checks

[The Python reference](reference.py) loads the archived numerical weights into PyTorch, reconstructs prompts independently and decodes 216 complete answers. The [JavaScript checks](check.mjs) compare every generated token, its probability and the attention distribution. All 1,416 tokens agreed. The largest probability difference was 0.00001221, and the largest attention difference was 0.000005444.

These are synthetic parity probes. Each condition covers six initial story lengths (1, 3, 6, 9, 12 and 15), two worlds and all three reserved schedules. The correction conditions append one extra statement. The target is the latest fact across the full history. An answer can be impossible from the retained window. The [results](results.json) list the individual misses.

| Condition | Exact sentences | Wrong values | Unknown when a value was expected |
| --- | ---: | ---: | ---: |
| Story alone | 30/36 | 0 | 6 |
| Correct record | 36/36 | 0 | 0 |
| Missing fact | 36/36 | 0 | 0 |
| Unrelated record | 30/36 | 0 | 6 |
| Later correction | 16/36 | 20 | 0 |
| Later correction with a stale record | 0/36 | 36 | 0 |

The first clue falls outside the window in the six 15-statement story-only probes. The model also struggles with conflicting versions inside the visible story. It followed every stale supplied record in this small test. The raw model cannot guarantee freshness. These probes reuse worlds across wordings and do not measure open-ended conversation or the external memory system.

## Reproduce

From this directory with Node 24, run `node check.mjs` to verify the archived JavaScript output against [the native predictions](reference.json). A passing check reproduces the recorded errors as well as correct answers.

Use Python 3.11, NumPy and PyTorch 2.11 to regenerate the native references from the supplied weights.

```sh
python -B reference.py
node check.mjs
```

To train a new model in a separate copy, the following commands replace weights, native predictions and measurements.

```sh
python -B train.py --seed 931751 --steps 3000 --count 50000 --device cuda
python -B reference.py
node check.mjs --write
```

Use `--device cpu` for a CPU build. The exported weights make inference repeatable. A second GPU training run with the same seed produced different numerical weights despite matching the final training-style development score. New fits require new end-to-end tests. Rebuild the enclosing app to use them in the browser or SoftN.
