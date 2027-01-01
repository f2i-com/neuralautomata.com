# Language NCA 1.1

**Can a 1M decoder learn from questions that need at most three reads and still follow six?** Yes, for the controlled question forms in this study. The new decoder got all 300 longer pairs right, including the correct intermediate values before and after an edit. On a separately written set of 72 questions with more varied wording, it recovered 55 plans. Moving a word to the front of the question can still break it.

[Open the offline lab](viewer/Language%20NCA%201.1.html) · [Run your own statements](REPRODUCE.md) · [Inspect the results](results/depth.json) · [Published 1.0 study](https://github.com/f2i-com/neuralautomata.com/tree/45dced43df5020ede7e8a86e06e6dd25a00405b6/experiments/language-nca-1.0)

## Try changing one word

> Where does the person the person the person Lance trusts **helps** follows live?

Select **Middle read** in the [lab](viewer/README.md). Lance trusts Alice. Alice helps Orla, trusts Dana and follows Mara. All the facts stay fixed. The highlighted verb chooses which report about Alice matters.

| Middle word | Complete route from Lance | 1.1 | 1.0 pilot |
|---|---|---|---|
| helps | Alice → Orla → Rafi | Perth | Darwin |
| trusts | Alice → Dana → Edda | Hobart | Darwin |
| follows | Alice → Mara → Otis | Sydney | Darwin |

Mara really does live in Darwin. Skipping the middle operation reaches her city instead of asking whom she follows. That makes the shorter answer plausible. The 1.0 pilot produced exactly the shortened plan on 100/100 archived four-read questions, including all 26 with three different verbs. Both 10M readers did so on 95/100. The 1.1 reader recovered all 100 complete plans. [Five-checkpoint audit](MIDDLE-AUDIT.md)

![Interactive memory path and competing readers](viewer/preview.png)

## What changed in the decoder?

The original decoder generated a whole instruction sequence from the question. The new version applies the same small decoder to each word separately. It can emit a registered person, one operation, a stop or nothing. Training sees the complete intended sequence, without labels saying which word means which operation. A blank between word positions permits two consecutive instances of “trusts” to survive. The executor validates the sequence, then takes each next address from the previous read. A missing or disputed fact ends the search.

This deliberately builds left-to-right composition into the architecture. The model learns which operations to emit. The program supplies the name registry, word boundaries, six-read limit, permitted fields, address traversal and stop-on-conflict behaviour. It does not learn a general recursive reasoning algorithm. [Training method and limitations](METHOD.md)

### New controlled tests

The training and development questions used one to three operations. The test generator used twelve randomly assigned person slots and all six terminal fields. Each paired world includes two paths. At depths two to six, changing just the first link chooses a different continuation. At depth one we change the value. A pair passes only if **every address, field, value and source** is right for both paths.

| Reader | 1–3 reads /300 | 4 reads /100 | 5 reads /100 | 6 reads /100 | Middle-word questions /2,700 | Independent plans /72 |
|---|---:|---:|---:|---:|---:|---:|
| 1.0 browser pilot | 300 | 0 | 0 | 0 | 0 | 30 |
| Whole plan, stream 11 | 300 | 0 | 0 | 0 | 36 | 30 |
| Whole plan, stream 23 | 300 | 2 | 0 | 0 | 218 | 30 |
| Whole plan, stream 47 | 300 | 2 | 0 | 0 | 188 | 30 |
| **Word alignment, stream 11** | **300** | **100** | **100** | **100** | **2,700** | **55** |
| Word alignment, stream 23 | 300 | 100 | 100 | 100 | 2,700 | 55 |
| Word alignment, stream 47 | 300 | 100 | 100 | 100 | 2,700 | 54 |

All readers here use the new grid and correct typed writes. The whole-plan controls saw the same short questions for the same number of updates. All three aligned runs also returned the right prefix and stopped at the first missing or disputed record on all 600 worlds in each condition. The exact store and fixed local propagation rule matched the trained grid on these paths.

The middle-word test is an independent implementation of the described counterfactual design. It uses 100 repetitions of 27 verb triples, grouped into 900 sets of three questions on shared facts. All three aligned readers got all three routes correct in every set. The old pilot reached the fourth, deliberately misleading city every time. These are related synthetic questions. There are far fewer than 2,700 distinct constructions. [Generator](eval/worlds.py) · [All predictions](results/middle.jsonl.gz) · [Paired evidence](results/paired.jsonl.gz)

### When the writer must read sentences

We next replaced the typed operations with 14,100 simple statements and corrections. The frozen pilot and four main 1.0 writers each decoded every operation correctly. With the same 1.1 planner, each achieved 600/600 paired paths and 2,700/2,700 middle-word paths. Familiar wording and registered names make this a narrow test. [Writer scores](results/writers.json)

The [original 1.0 test](REGRESSION.md) includes harder statements. Replaying the pilot's own writes, correct original-and-edited answers rose from 288/600 with the old planner and exact store to **583/600** with the new planner and grid. At depths four to six the change was **0/300 to 293/300**. The selected planner produced 600/600 correct plans. All 17 failed pairs involved write errors. One example was “Leyla now lives in Darwin.” The pilot requested clarification and stored no city.

### What still breaks?

The [independent panel](fixtures/BLIND.md) was prepared separately and its hash pinned before the scoring run. It tested plans only. The chosen model scored 11, 9, 8, 9, 9 and 9 out of 12 at depths one through six. That is **27/36** long plans, up from 0/36, and **28/36** short plans, down from 30/36. Of its 17 errors, 12 were rejected plans and five were wrong valid plans. For example, “What is the job of the person Théa follows?” places the final operation before the starting name. “What city does the person Míša follows call home?” lost the city read. A useful next test is to learn how to defer an early operation until the end of the route. [Every question and word decision](results/blind.json)

## What changed in the cells?

The 1.0 pilot's peak city-dependent difference at the input fell from 0.0211 after one tick to 0.000368 at tick seven. At the far corner it was only 0.00000000745. The new rule uses separate travelling pulses and persistent storage. A gated residual update replaces the stored value only where a pulse arrives. In a [14-tick replay](results/signal.json), the far-corner difference reached 0.928 at tick seven and remained there through tick fourteen. State encodings and scales changed, so the decisive measure is what can actually be recovered.

| Check | Result |
|---|---|
| One supplied city, read only at the far corner | 1.0 got 0/192. The new learned and fixed rules each got 192/192. |
| Read one tick early or cut the diagonal | 0/192 for the new rule in either condition |
| Retain a city through 284 unrelated writes | 100/100, followed by 100/100 correct overwrites |
| Cut the path only during an edit | All 100 old answers survived incorrectly. A broken path can look like successful retention. |
| Compare with five Recall NCA 1.11 readers | All tied at 164/164 typed paths. |
| Train first on 1×1, then 2×2, then 4×4 | 46% fewer forward cell updates at equal optimiser steps. All twelve runs reached 12,288/12,288 final channel decisions. |

The grid has to communicate across six edges. The evidence does **not** establish an advantage over fixed routing or a dictionary. Each explicitly selected source, person and field gets its own 832-byte plane. Untouched planes do not evolve on unrelated writes. Six distinct addresses already use 4,992 bytes of persistent arrays, compared with 2,048 for the shared 1.0 grid. The capacity and addressing changes matter.

[Cell rule, cuts and memory budget](CELLS.md) · [Progressive training and intermediate loss](CURRICULUM.md) · [Matched Recall 1.11 comparison](RECALL-CONTROL.md) · [Reproduce offline](REPRODUCE.md)
