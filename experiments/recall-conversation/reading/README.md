# Reading a fact in different words

Try “Ines calls Wellington home.” or “By day, Remy is a nurse.” A small bidirectional Transformer finds the name, the field and the words that express its value. Each candidate retains its full source sentence. A person must check the draft before storing it. The extractor has no access to memory or the network.

```js
import {review} from './guard.mjs';
const result = review('Mira is friends with Leo. Leo calls Hobart home. Leo earns a living as a baker.');
// Mira → friend → Leo
// Leo → city → Hobart
// Leo → job → baker
```

## How it learns

[The generator](corpus.py) makes synthetic examples with separate labels for the field and each word’s role. [Training](train.py) used 8,028 distinct token sequences, seed 5831, 2,000 AdamW updates and batches of 160. The 52,450-parameter model has three bidirectional Transformer blocks, four attention heads, width 40 and feed-forward width 80. It learned from scratch with 290 tokens. One head predicts a city, job, instrument, pet, hobby, friend or rejection. A second labels words as subject, value or outside both spans. All 8,028 training sequences matched their labels on the recorded run.

[Portable JavaScript inference](network.mjs) uses the exported weights and ordinary arrays. The reader masks capitalised name-like tokens before inference, then copies the original spans. [The model wrapper](model.mjs) declines unrecognised lowercase words, questions, coordinated facts, common negations, pronoun-only references, uncertainty cues and malformed spans. These checks supplement the learned rejection class. A 0.92 cutoff applies to the weakest selected field or token probability. This number is uncalibrated and cannot show that a fact is true.

Use one named fact per sentence, up to 15 tokens including possessive markers. Passages above 4,096 characters are returned intact in the skipped list. Names and cities need capitalisation. Some ordinary words can be mistaken for names. The occupational and activity vocabulary is narrow. The [earlier grammar](../prose/README.md) handles some pronouns and joined clauses that this model deliberately skips.

## Frozen results

[The test generator](cases.py) checks exact token overlap with training. [The full results](results.json) preserve every proposal from the original reader before adding the optional UI guard. Correct extraction requires the exact subject, field and value.

| Test | Neural reader | Earlier grammar |
|---|---:|---:|
| New combinations of familiar words | 131 / 144 | 36 / 144 |
| Contributor examples | 6 / 12 | 2 / 12 |
| Contributor examples outside training | 2 / 8 | 1 / 8 |
| Unsupported statements correctly declined | 46 / 48 | 48 / 48 |
| Unsupported statements outside training correctly declined | 35 / 37 | 37 / 37 |

The first group repeats 24 wordings with six fillers each. None exactly matched training after masking. These cases share sentence fragments and vocabulary with the generator. They are correlated. Another contributor provided 12 phrases without reading the new code or examples. Four happened to match training. The eight unseen prompts show that unfamiliar words and syntax remain difficult. The subset rows overlap their parent rows.

The neural reader withheld 12 supported combinations and truncated “guinea pig” to “guinea” once. It mistook owning a violin for having a pet and liking a city for living there. The optional [review guard](guard.mjs) was added **after** these failures. It checks complete candidate values against the training vocabulary for four fields and withholds non-hobby claims containing opinion cues. Replaying the same tests kept 131 correct combinations, withheld 13 and declined all 48 unsupported inputs. This replay is a regression check. The guard needs fresh independent testing.

## Reproduce

From this folder with Node 24 and Python 3.11, run

```sh
python -B cases.py
node check.mjs
node guard-check.mjs
```

The [check](check.mjs) compares JavaScript predictions and probabilities with 64 PyTorch training examples and reruns the frozen comparison. All field and token decisions agreed, with maximum probability difference below 0.000001. The sibling `prose/` folder supplies the earlier reader.

To replace the exported model, training reference and guard vocabulary in a working copy with PyTorch 2.11, run `python -B train.py`. Use `--cpu` to force CPU training. The recorded run used CUDA. Different hardware may yield different weights. The separate `--write` options on `cases.py` and `check.mjs` replace the archived fixtures and results respectively.
