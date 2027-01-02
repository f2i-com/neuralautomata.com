# Matched memory comparison

On 192 original answerable chains, exact Graph recovered every proof. Grid recovered 119 before any neighbourhood updates and 99 after four. Checking the top four candidates in Hybrid lifted the four-update result to 181. The same Hybrid score was possible with neighbour inputs removed. These observations give no consistent evidence that local communication improved retrieval in this test.

## What was held constant

The lab uses constructed directed facts and a supplied plan consisting of a start name and one to four relation names. All readers get exactly the same current facts in the same order and the same plan. There is no English parsing, training, document history or decoder. The test isolates retrieval after extraction. It measures neither overall reading accuracy nor the ability to invent plans.

There are 48 seeded groups per hop count. Each starts with 32 individually numbered facts in random order. Every subject–relation key is unique. The intermediate steps follow `trusts`. The final relation cycles through `trusts`, `works_in`, `visited` and `lives_in`. The generator builds two parallel chains, adds distractors with possible subject or relation overlap, then permutes the rows. Gold comes from the construction. Fact IDs carry no position in the chain.

Each group includes the original, a fresh shuffle, a one-value edit outside the target chain, and a role swap exchanging the subjects at one step across the two chains. The swap preserves all keys but changes the required proof and endpoint. There is also a separate deletion for **each** required step. Deletion happens before encoding, with the remaining 31 rows packed together. Each reader starts fresh on each variant.

## How the readers work

- **Graph** performs one exact key lookup per requested relation. Unique keys make this a deterministic upper bound.
- **Plain** gets one exact lookup. It cannot return a complete multi-hop proof.
- **Grid** uses the frozen 2.2 WASM checkpoint through `Logic20.grid`. Each occupied cell receives a 64-channel write. The grid is 16 cells wide with orthogonal neighbours. Each query ranks all cells by the checkpoint’s read score. Only the top cell is inspected for an exact key match. Tied scores use document order.
- **Hybrid** inspects up to the first four ranked cells for the same key. It has no access to the full Graph index or a fallback path. The extra comparisons give it a larger verification budget.
- **Self only** retains the same learned updates but zeros the 64 neighbour channels before each update. At zero updates, both conditions reduce to the same write and read.

The number of updates applies to the encoded document once. Each later lookup uses the value returned by that reader’s own previous selection. A shared controller performs chaining and rejects incomplete or mismatched paths. No Graph result, reference answer or target ID enters the cellular reader. These are controlled readers built around the existing cells. The deployed viewer uses its own policies for planning and candidate selection.

## Exact proof counts

Success requires the correct endpoint **and** all source IDs in order. An incomplete path returns no answer and an empty ID list. The first four columns are original cases by depth. The final column pools all four answerable versions, which are paired observations.

| Reader | 1 hop /48 | 2 hops /48 | 3 hops /48 | 4 hops /48 | Original /192 | Answerable /768 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Graph | 48 | 48 | 48 | 48 | 192 | 768 |
| Plain | 48 | 0 | 0 | 0 | 48 | 192 |
| Grid 0 | 39 | 36 | 23 | 21 | 119 | 477 |
| Grid 1 | 39 | 34 | 23 | 22 | 118 | 475 |
| Grid 2 | 38 | 32 | 23 | 18 | 111 | 442 |
| Grid 4 | 37 | 28 | 21 | 13 | 99 | 390 |
| Grid 8 | 34 | 25 | 14 | 9 | 82 | 329 |
| Hybrid 0 | 47 | 47 | 46 | 47 | 187 | 749 |
| Hybrid 1 | 47 | 48 | 46 | 47 | 188 | 752 |
| Hybrid 2 | 47 | 47 | 45 | 46 | 185 | 744 |
| Hybrid 4 | 45 | 47 | 44 | 45 | 181 | 722 |
| Hybrid 8 | 46 | 44 | 37 | 32 | 159 | 640 |

### Paired checks

The second and third columns count originals whose returned ID list changed after the indicated intervention. The fourth counts correct new proofs after the role swap among originally correct cases. The last two give gains and losses on originals when restoring neighbour inputs at the same update count.

| Reader | Shuffle /192 | Distractor /192 | Correct swap given original | Gained | Lost |
| --- | ---: | ---: | ---: | ---: | ---: |
| Graph | 0 | 0 | 192/192 | — | — |
| Plain | 0 | 0 | 48/48 | — | — |
| Grid 0 | 4 | 2 | 96/119 | — | — |
| Grid 1 | 11 | 2 | 97/118 | 4 | 2 |
| Grid 2 | 16 | 2 | 88/111 | 8 | 9 |
| Grid 4 | 21 | 4 | 76/99 | 7 | 16 |
| Grid 8 | 29 | 2 | 60/82 | 11 | 21 |
| Hybrid 0 | 0 | 0 | 186/187 | — | — |
| Hybrid 1 | 0 | 0 | 187/188 | 0 | 0 |
| Hybrid 2 | 2 | 0 | 184/185 | 1 | 1 |
| Hybrid 4 | 5 | 0 | 174/181 | 2 | 2 |
| Hybrid 8 | 17 | 1 | 145/159 | 3 | 18 |

Even at zero updates, ties can make shuffling matter. At four updates Grid changed 21 responses after shuffling, compared with four at zero. The shuffled layout does not intentionally put related facts next to one another. This test cannot determine how a trained placement strategy, repeated keys or a different checkpoint would behave.

All readers abstained on all 480 deletions. This follows from the shared key check and unique paths. For Grid 4, only 208 of the 480 deletions had a correct corresponding original, so 208 demonstrations actually changed a correct proof into abstention. Pooling all masks with positives would reward readers that routinely abstain.

## Reproduce

Run from this directory with Node.js. The archived run used v24.19.0 with no installed packages.

- `node verify.cjs` regenerates cases in memory, checks each intervention, reconstructs answers from every recorded proof, recomputes metrics and compares against [metrics.json](metrics.json). This requires only files in this directory.
- `node cases.cjs` prints all generated cases as JSON Lines in the order of [trials.jsonl](trials.jsonl). The logs store the returned ID lists. A nonempty list decodes to the value of its final fact.
- `node run.cjs` checks the four viewer files against [checkpoint.json](checkpoint.json), reruns the checkpoint and compares each logged prediction. The default viewer path is `../../language-nca-2.2/viewer`. A different path containing those same assets can be passed as the first argument.
- For a fresh archive, `node run.cjs --save` writes the predictions and checkpoint manifest, then `node verify.cjs --save` writes the metrics. Normal verification leaves the archive unchanged.

The offline checks establish score and evidence consistency. Replaying the checkpoint is a separate check of how the predictions were produced.
