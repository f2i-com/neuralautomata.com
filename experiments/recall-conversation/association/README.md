# Finding a field by meaning

A person has a stored field named **instrument**. Someone asks “What does Mira play?” The encoder ranks the fields available for that person. If both **instrument** and **sport** are present, the small difference between the two scores prompts a clarification. The caller decides which person to look up and retrieves the value from memory.

## Evidence

| Test | Normalised text | Lexical similarity | Initial encoder policy | Revised encoder policy |
| --- | ---: | ---: | ---: | ---: |
| Familiar associations | 0/24 | 3/24 | 24/24 | 24/24 |
| New combinations in the question | 0/36 | 9/36 | 32/36 | 29/36 |
| New combinations in stored labels | 0/12 | 1/12 | 12/12 | 12/12 |
| Related alternatives | 1/12 | 3/12 | 12/12 | 12/12 |
| Exact custom phrases | 12/12 | 12/12 | 12/12 | 12/12 |
| All answerable | 13/96 | 28/96 | 92/96 | 89/96 |
| Ambiguous requests declined | 16/16 | 15/16 | 16/16 | 16/16 |
| Unsupported requests declined | 20/20 | 9/20 | 19/20 | 20/20 |

The [initial run](initial.json) selected a wrong label on one answerable input and declined three. It associated “place of employment” with **job** and “pet age” with **age**. We then [changed the acceptance rule and subject masking](changes.patch). A multiword question with no familiar adjacent word pair requires a stronger score. The [revised run](results.json) declined seven answerable inputs and every control. The weights stayed fixed. This is a development comparison after seeing the errors. The table shows the lexical controls with the revised masking. The initial lexical control scored 27/96.

A [separate follow-up](followup.json) used the revised policy unchanged. With just two candidate labels per item it selected 24/24 new question combinations and declined 10/12 controls. **Two wrong answers remain.** “Animal birthday” selected **pet** and “brother’s favourite dish at work” selected **food**. The app should show the selected field. A high score does not establish that a request can be answered or that two relationships mean the same thing.

The [seeded comparison](cases.mjs) uses eight shuffled choices for answerable and ambiguous cases and two for unsupported cases. Seed 80411 fixes candidate selection and order. The normalised baseline accepts only an exact surface or token match. The second baseline also compares word sets and character trigrams using cosine similarity. It takes the larger similarity times 0.94 and requires 0.42 with a 0.12 lead. Both baselines share the encoder’s question extraction. The test checks that the 36 combination queries and 12 new labels are absent as full normalised sequences from training. Parts of them can be familiar. The 24 new follow-up queries are also absent from the first question list. Most examples deliberately use paraphrases, so these counts do not estimate performance on typical chat traffic. They measure field selection alone.

## Training

[The corpus](phrases.json) consists of hand-written English paraphrases, including 40 groups of related fields, three groups of distracting expressions and nine cues such as “play” that point to two groups. These associations are modelling choices. A real teacher and mentor may be different people.

[Training](train.py) uses 621 unique normalised phrases. Each phrase supplies word features and adjacent word pairs with half weight. A shared encoder applies a learned 48-wide projection, a tanh activation, another 48-wide projection and unit normalisation. The training loss compares all pairs’ cosine similarities to the similarities of their group memberships. A shared group gives a target of one. Disjoint groups give zero. An ambiguous cue shares partial weight with each of its two groups. AdamW runs for 400 steps on CPU with seed 64301.

The 36,528 learned weights ship as two signed 8-bit matrices with separate scales. Repeating training locally reproduced both matrices byte for byte. The runtime receives a vocabulary of features and weights. It needs no fixed list of relationship IDs, user facts, remote service or training examples.

## Runtime

```js
import {rank, match, prepare, dot} from './rank.mjs';

match('tutor', ['coach', 'mentor']);                // 'mentor'
match('play', ['instrument', 'sport']);             // null
match('tram route', ['job', 'tram route']);        // 'tram route'
rank('pastime', ['hobby', 'job']);                 // best first

const p = prepare('occupation', ['job', 'company']);
const result = p.finish(p.labels.map(v => dot(p.query, v)));
```

The caller can substitute graph dot products for the last line. Supply one scalar per candidate in the original order. The vectors are 48-element Float32 arrays. The checks verify the same choices for JS accumulation, rounded float32 accumulation and reversed input order.

A surface match takes precedence, followed by an exact match of the content tokens. Otherwise the score is positive cosine similarity times 0.94. With an unknown content word, partial lexical overlap contributes at most 0.45. Novel labels remain available through exact matching. The usual minimum is 0.55 and an unfamiliar combination needs 0.85. The winning suggestion needs a 0.12 lead unless it has a higher exact-match tier. Ties and low scores return null. Scores are ranking aids. They are uncalibrated.

## Reproduce

From this directory with Node 24, run

```sh
node check.mjs
node followup.mjs
```

Each command compares with its recorded outputs, including known errors. Use `--write` only to replace the measurements. In a separate copy, reverse `changes.patch` and run `node check.mjs --write` to reproduce `initial.json`. To replace the trained weights with a new build using Python 3.11, PyTorch 2.11 and Node 24, run

```sh
python -B train.py
node check.mjs
node followup.mjs
```
