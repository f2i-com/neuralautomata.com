# Training label fidelity

Both recipes reconstructed all 10,000 expected outputs from their own word labels. A separate check found some intermediate links attached to the wrong words. The whole plans still matched.

| Measure | `language.generate` | `variety.varied` |
|---|---:|---:|
| Exact valid plans | 8,091 / 8,091 | 8,388 / 8,388 |
| Correct rejections | 1,909 / 1,909 | 1,612 / 1,612 |
| Valid plans at depth 1 / 2 / 3 | 1,637 / 2,641 / 3,813 | 1,362 / 2,483 / 4,543 |
| Distinct valid field paths | 117 / 117 | 117 / 117 |
| Valid rows with intermediate words in a different order from the path | 744 | 641 |
| Valid rows with intermediate labels in a different order from the path | 720 | 631 |
| Intermediate labels inconsistent with the marked word | 64 / 12,718 | 28 / 13,810 |
| Affected valid rows / rejected rows | 24 / 8 | 10 / 4 |

## Where the discrepancy comes from

All affected rows came from `phrases.examples`, which supplied 3,234 basic rows and 1,733 varied rows. Its loop assigns `prefix[j]` to the next marked word in text order. An outer passive can put the second operation before the first in English. The two operations then receive each other's labels when the verbs differ. The legacy branch in `language.generate` preserves that order as ordinary links, so the decoder emits the intended path. For rejections, the absence of a terminal label already determines the outcome.

For example, basic row 342 and varied row 663 contain “the one helped by the person whom Art trusts”. The two intermediate reads are `trusts` then `helps`. The annotations assign `trusts` to “helped” and `helps` to “trusts”. The decoder reads these labels left to right and returns the requested plan.

No such conflicts occurred among the 6,766 basic and 3,585 varied rows from `language.build`, or among the 4,682 rows from `variety.complex_example`. The varied recipe reuses a prefix of the basic stream, so the two samples overlap.

## Method and limits

From the experiment directory run `python -B -m eval.labels`. The diagnostic streams the first 10,000 rows of each recipe with seed 11. It uses `Lexicon.extract` for words and registered starts, then gives `syntax13.interpret` a score of one for each supplied role and zero elsewhere. The expected output includes the registered slot and ordered fields, or no plan for an empty field list. Source identification uses the suspended generators' local variables at each yield. The second check maps each annotated intermediate word to the relation it expresses in these specific grammars.

Both streams cover all 17 role IDs and all field combinations formed by zero to two intermediate reads and nine possible terminal reads. The checks measure consistency of generated annotations through depth three. They do not assess learned predictions, grammatical quality, or the meaning of unmarked text. The diagnostic uses no challenge data. [Detailed counts and affected rows](results/labels.json) include overlapping groups by source, depth, order, and terminal field.
