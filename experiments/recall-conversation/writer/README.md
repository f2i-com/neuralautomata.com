# Turning one remembered fact into a sentence

A small word-level neural language model writes a sentence from one retrieved record. The reader supplies the subject, field and value. The writer has no access to the memory grid, conversation history, network or page. A change of phrasing cannot write a new fact.

```js
import {write} from './write.mjs';

const fact = {subject:'Leo', relation:'instrument', value:'cello'};
write(fact, 1).text    // Leo plays the cello.
write(fact, 2).text    // The instrument Leo plays is the cello.
write(fact, 3).text    // Leo’s instrument is the cello.
```

Display `text` using `textContent`. Do not interpret it as HTML. The outputs are plain strings containing user-provided text. Use a positive integer seed. Different seeds can produce the same wording. Seed zero deliberately samples the extreme lower tail of the distribution and is useful for demonstrating a fallback.

## What the model does

1. Conventional code selects one of 14 conditions from the exact field label. A mentor, teacher or friend uses the person-link condition. Unknown fields take the custom condition. The only information the network sees about the record is the condition. It cannot look up or predict personal details.
2. A [single-layer GRU](decoder.mjs) sees the condition as its first input. It predicts each successive word, slot or punctuation token from a vocabulary of 49 choices. Every sampled token becomes the next input until the end marker or a 16-token limit. The model uses 16-dimensional input embeddings, 32 hidden units and 7,425 parameters. The browser uses the exported weights directly.
3. The seed supplies a quantile in the unit interval. At each prediction the decoder forms the full softmax at temperature 0.90, chooses the interval containing that quantile and rescales the point inside the interval. The seed never indexes a training row. The network can generate an invalid sequence.
4. [A separate validator](write.mjs) requires a complete sentence, one subject, one value and a permitted arrangement of words for the field. It checks the proposed text only after sampling. It never supplies a next word. The renderer inserts the exact stored strings, handles English articles and attaches punctuation. Generic labels are quoted. If the wording fails validation the app shows the three literal fields and reports `generated: false`. There is no retry.

For the first example the decoder emitted `{s} plays {the} {v} . <end>`. Here `{s}` copies Leo, `{v}` copies cello, and `{the}` requests a definite article unless the value already has a determiner. Other sentences use `{r}` for a field and `{a}` for an indefinite article. The latter uses spelling heuristics and can make mistakes with unfamiliar pronunciations.

The result includes `rawTokens` and `scores` for the complete sample. The smallest sampled token probability is `score`. It says nothing about the truth of a fact. `tokens` contains the approved sequence without its stop marker, or an empty list on fallback. `kind`, `relation`, `reason` and `generated` identify the chosen condition and outcome.

Use one short, plain-text subject, field and value. The upper limits are 40, 48 and 80 UTF-16 code units. Invalid inputs, including control characters and angle brackets, return a neutral message. Sentence-like punctuation or slot delimiters trigger a literal display. For all fields the caller remains responsible for choosing a suitable value and verifying that memory retrieval picked the intended fact.

## What the tests show

The [primary check](audit.mjs) uses eight held-back names with eight field and value pairs per condition. All 896 combinations were run under 16 distinct seeds each. The [recorded measurements](results.json) include every failed raw sentence. The test compares the raw tokens with the intended field’s training frames, then checks the displayed result with independently written reference strings including punctuation and article choice.

| Measurement | Result |
| --- | ---: |
| Complete samples matching an intended frame before validation | 14,279 / 14,336 |
| Raw samples with an unapproved phrase | 41 |
| Raw samples with a missing or repeated slot | 16 |
| Rejected samples displayed as literal records | 57 / 57 |
| Wrong displayed records detected by the fixture | 0 |
| [Native PyTorch](reference.json) and JavaScript samples with identical tokens | 168 / 168 |

For example, when the record said Xanthe’s advisor was Mina, seed 404244513 produced a phrase about a birthday. The validator rejected it and the app displayed “Xanthe · advisor · Mina”. This is why validation remains necessary despite the small vocabulary. Across 1,274 sampled tokens the largest probability difference between implementations was under 0.0000011. The checks also cover 294 malformed sequences, invalid inputs, literal copying and all three first-seed alternatives per condition.

**Limits.** The network learns the wording of 42 short training sentences. The guard deliberately limits which constructions can reach the screen. Names and values are copied outside the network, so the 14,336 attempts test decoding and rendering on a narrow grammar. They provide no evidence of open-ended writing, fact verification, or understanding an unfamiliar relationship. A simple fixed sentence would also preserve the three fields. This experiment measures how often a learned writer can vary the wording while preserving them. Domain choices matter. For example, city means a place of residence, and instrument means a musical instrument the subject plays.

## Reproduce or edit

Run the check from this directory with Node 24. A pass means the same measured results, including the reported raw misses.

```sh
node check.mjs
```

The [training data](sentences.json) has three delexicalised forms per condition. Each sentence is split at spaces, including before punctuation. Training uses full-batch teacher forcing with next-token cross entropy, AdamW, a cosine learning-rate schedule and gradient clipping for 580 updates. All 42 sentences are training data. The names and values in the audit are never used by the trainer.

In a separate copy, with Python 3.11 and PyTorch 2.11, regenerate the weights and native reference using

```sh
python -B train.py --seed 92413
node check.mjs
```

A second CPU training run here reproduced the weights, native samples and recorded measurements byte for byte. Other environments may round differently. For new wording, review the separate acceptance grammar in `write.mjs` and the expected surface forms in `audit.mjs`. Use `node check.mjs --write` only to replace reviewed measurements. Rebuild the enclosing app to include changed weights in its offline bundle and SoftN package.
