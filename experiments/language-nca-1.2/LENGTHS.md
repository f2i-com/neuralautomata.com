# Depth transfer to 48 reads

The frozen 1.2 planner produced **2,000 exact plans out of 2,000**. All **8,000 predicted traces** matched their expected paths, including each change to the live cell state. These results apply to synthetic questions whose relation words occur in traversal order.

## Results

Each depth and registry size has 100 paths. Each path is asked twice, once in nested canonical wording and once as a sequence of paraphrased instructions. Each table entry gives the number of exact plans and the number with exact traces in **all four** states, both out of 100. Widths share relation sequences and sentence templates. The paired observations are dependent.

| Reads including city | 64 nested | 64 paraphrase | 128 nested | 128 paraphrase | Nested tokens | Paraphrase tokens |
|---:|---:|---:|---:|---:|---:|---:|
| 3 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 11 | 19–26 |
| 6 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 20 | 40–56 |
| 12 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 38 | 86–105 |
| 24 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 74 | 180–208 |
| 48 | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 | 146 | 366–409 |

Gold plans supplied directly to the widened cellular executor gave **4,000/4,000** correct traces. All terminal answers also matched. A missing link must stop the trace on the correct person and field with `Unknown`. An early stop could yield the right answer by accident, so the trace metric checks every ordered (person, field, value) triple as well.

## What changed during a trial

For depth *d*, draw *d* − 1 relations independently from trusts, follows and helps, then append city. A single named start resolves through a shuffled registry. The canonical prompt nests one noun phrase per edge. The paraphrase varies active and passive clauses and pronouns. The planner receives the question and registry, with one constant ceiling of 64 reads. No length, path, facts or edit data are supplied to the planner.

1. Load a main path and a disconnected suffix. Give every nonterminal a decoy city. Read the main destination.
2. Overwrite only its city and repeat the same plan.
3. Overwrite one relation to enter the alternate suffix. At depths 3, 6, 12, 24 and 48 this is read 2, 4, 8, 16 and 32 respectively. The new endpoint has a third distinct city.
4. Retract a uniformly selected relation on the now active route. Check the exact prefix through the retracted address.

The two routes share their prefix and have disjoint suffixes. The 48-read case uses 64 distinct people across the branches. The expected paths are assembled from the sampled routes independently of the cell readout.

## Scope of the extrapolation

- Training examples for the expanded planner use at most three reads. The ordinary interface allows six reads, 80 tokens and 12 person slots. This standalone experiment lifts those limits locally. At 48 reads the path has **47 relations and one city read**. Eight hundred prompts exceeded the ordinary token cap.
- The helper retains tokenization, cached lexical features, the trained context head and the deferred-goal readout. A slot's lexical feature reuses one of the 12 trained person tokens by index modulo 12. The exact address is retained by the name registry. All 36 ordinary short-input plan comparisons agreed. This tests one named start at a time and does not demonstrate learned discrimination of 128 name embeddings.
- The single-source executor widens each 4×4 plane from 13 to 65 or 129 channels, including the erasure channel. The 1.1 learned scalars, seven ticks, north/west messages, southeast readout and threshold stay fixed. A unit write pulses only one channel, so the seven scalar pulse and gate vectors can be shared. Each gate updates the entire live channel vector. At width 12 every cell matched the original grid exactly through 54 sequential writes and retractions covering all fields. At both larger widths every hop comes from the live southeast latch.
- Full width increases storage. The dense float32 state uses about 1.52 MiB at 64 people and 6.05 MiB at 128 people for six fields and one source. Unused slots are available as addresses. A trial uses at most 64 people across both branches. No capacity threshold, competing sources or performance above 48 reads was measured.
- Relation words in both styles are explicit and ordered. Local classification plus a pooled summary can reuse the same word patterns across many positions. The result shows transfer to longer versions of these patterns. It leaves open performance on natural long questions, reordered clauses, implicit repetitions, arbitrary goals and ambiguous references.

Run `python -B -m eval.lengths` from the 1.2 directory. The fixed seed is 927410. [Detailed counts and file hashes](results/lengths.json) include per-state path and answer scores. The [driver](eval/lengths.py) uses the existing weights without retraining.

## Exploratory stress test after the original run

An audit found no gold length, expected path or cell contents entering inference. The original wording does give one strong shortcut. Reading relation words from left to right recovers the requested order, even in the nested canonical form. Exact names are supplied by the registry. The initial test therefore leaves open whether the planner can ignore irrelevant mentions or compose operations in a different order.

The follow-up keeps the 128-slot paths, frozen model and fixed 64-read ceiling. It scores **plans only**, with 100 prompts per column per depth. This is a post hoc diagnostic using the original paths. It adds no independent test worlds and changes none of the scores above.

| Reads | Active | Neutral filler | Quoted relation | Alternate wording | Passive clauses | Paired nested passives |
|---:|---:|---:|---:|---:|---:|---:|
| 3 | 100 | 100 | 73 | 92 | 100 | 40 |
| 6 | 100 | 100 | 37 | 74 | 100 | 8 |
| 12 | 100 | 100 | 17 | 62 | 100 | 0 |
| 24 | 100 | 100 | 1 | 30 | 100 | 0 |
| 48 | 100 | 100 | 0 | 7 | 100 | 0 |

**Distractors and wording.** Independently select each edge with probability 0.15. At the same selected positions, insert either “Ignore the word ‘paper’.” or a corresponding instruction quoting an irrelevant relation verb. The neutral words vary. A third variant replaces the selected clauses with wording such as “has faith in”, “is following” or “lends a hand to”. Unchanged examples remain in the table. Of the 372 prompts with at least one change, neutral fillers retained 372 exact plans, quoted verbs yielded 372 overlong plans, and alternate wording retained 137 exact plans. The other 235 plans were too short. Longer questions offer more opportunities for a change, so these declines combine wording sensitivity and exposure.

**Order.** Compare “Find the person trusted by Neri. Find the person helped by that person.” with “Find the person helped by the person trusted by Neri.” Both request trusts then helps. The nested condition combines consecutive pairs in this fashion, leaving an odd final edge alone. For 48 prompts, every pair happened to use identical relations. These accounted for all successes. On the **452 prompts requiring an actual reorder, zero plans were exact**. All had the right length and 397 matched the literal verb sequence, including all 100 at depth 48. The ordered result shows that this planner can emit long sequences of familiar instructions. The paired comparison exposes a failure to resolve reversed compositional order.

Reproduce with `python -B -m eval.stress`. See the [stress driver](eval/stress.py) and [separate counts](results/stress.json).
