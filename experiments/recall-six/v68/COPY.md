# Names, places and missing links

A good response has to preserve spelling. When a link is missing, the useful next step is to ask about that link. We tested these separately by changing the person and place in a short conversation while holding the question fixed.

Each of four groups contains 32 pairs. Each pair has two conversations and passes only when both answers match the target. We ignore surrounding whitespace, Unicode composition, straight versus curly apostrophes and one final punctuation mark. Capitalisation, spelling, word order and the rest of the sentence matter. An appropriate alternative question can fail this test.

| Test | 6.7 draft | 6.8 writer alone | 6.8 reader alone | Both | Both after checking |
|---|---:|---:|---:|---:|---:|
| Accented set | 3 | 14 | 3 | 14 | 32 |
| Plain set | 28 | 30 | 28 | 30 | 32 |
| Ask for the missing city | 0 | 0 | 0 | 24 | 32 |
| Ask for the missing friend | 0 | 0 | 0 | 24 | 32 |

The two positive groups require tracing one or two friend links before reading a city. The missing groups include an unrelated city and an incomplete path. For a missing city we want “Where does Mădălin live?” For a missing friendship we want “Who is Mădălin’s friend?” A generic refusal earns zero on these requests even when it avoids an invented answer. The spelling sets use different names and cities, so their difference cannot be attributed to accent marks alone. Each list is reused. The pairs are descriptive examples, not independent population samples.

## What changed

On the 64 individual turns in the accented set, the full sentence was exact 18 times in 6.7 and 38 times in 6.8. The name appeared intact 35 → 48 times, and the city 33 → 50. These substring measures can count a correct word in a wrong sentence. One 6.8 draft reads “Mānthera lives in Rāga.” The checker recovered “Mădălin lives in Rīga.” Both versions already displayed all the correct positive answers after checking.

The new reader identifies where a supported path ends and supplies a short clue. Only the combination of that clue and the new writer produced exact paired questions. On their own, the reader's display rules can already ask all 64 paired questions with either writer. Both writers with both readers had zero false verifications here. On missing cases a correct display must remain unverified. This is a controlled English test with a narrow question grammar.

## Reproduction

Run these commands at the website root in a fresh study directory. The second command freezes inputs without running either writer. The third checks that the inputs are identical before generation. Use the packed writer from training or its installed copy.

```powershell
$v = 'experiments/recall-six/v68'
$c = '../recall68-reproduction/copy'
python -B "$v/copy-cases.py" "$c"
node "$v/copy.mjs" "$c"
node "$v/copy.mjs" "$c" "$v" cuda:0
node "$v/copy-review.mjs" "$c"
```

The frozen challenge SHA-256 is `d9b2ff31759e15592fb9fa2580d88a1170aeaa1c9c914007bdf445ba6c0276ba`. In the final player replay, all 256 candidate inputs, displays, origins and verification decisions agreed with the study. The evidence archive includes the original messages in `copy/challenge.jsonl`, per-turn outputs for each writer, the four comparisons in `copy/scores.json` and the replay in `copy/review.json`.
