# Programmed memory controls

These experiments measure storage when a caller already knows how to extract the facts and formulate the query. The caller supplies triples in write order and a path such as `["tess","knows","likes"]`. No store receives the answer field, the neural activations or the raw text. There is no training budget, language model or next-token distribution for these controls.

## Run locally

Use Node.js 24 in the Recall NCA 1.0 folder. No package installation is needed.

```sh
node controls/test.mjs
node controls/benchmark.mjs
```

The test reconstructs all 240 rows and compares them to the original pilot's JavaScript replay. It also checks edits, missing keys, collisions between person and value names, graph capacity, serialisation, erasure and relearning. The benchmark checks the input digest, scores and seeded damage counts against [the recorded run](results.json). To intentionally refresh the report and timings use `node controls/benchmark.mjs --write`.

## What each system does

* **Recall** imports the pilot's [16×16 cellular store](../pilot/original/replay/grid.mjs) unchanged. It learns 256 local prototypes of 64 components each. Keys and generations are explicit. Retrieval ranks surviving cells and verifies the exact key and generation. Literal values live in cell records. A first write creates two copies. Sleep can fill the other two positions in a 2×2 tile and update prototypes.
* **Key-value** uses a JavaScript Map indexed by canonical subject and predicate. The last write replaces the previous value.
* **Association graph** uses the site's [eight-slot association graph](association-graph.mjs) unchanged. Our adapter makes one bipartite layer per predicate. Each subject links to its current value. A repeat strengthens the edge. A correction removes the old edge. One spread and ranking pass per path element yields the next label. Each layer has 264 bytes of typed arrays plus labels and object overhead. A layer holds at most eight distinct subject and value vertices combined.

All three follow the supplied path one lookup at a time. Sleep is a no-op for the Map and graph. The tests favour exact retrieval by construction. A perfect two-hop score here shows that a supplied path works. It says nothing about inferring a path from language.

## Results

All three stores answered **240/240** pilot questions and both questions on **96/96** different-colour contexts. Each also scored 240/240 after a stale write, correction, sleep and JSON round-trip, and 240/240 with 32 other writes inserted before the query. Each matched every supplied label on all twelve groups in [the common probes](../data/probes.json). The dialogue and passive phrasing are absent from the structured facts. Those rows cannot establish resistance to distracting words or unfamiliar syntax. The 32-write test directly exercises interference from additional entries.

### Erasure and repair

The first experiment uses the same 120 two-fact pilot contexts as the neural damage probe. All copies start awake. The erasure rate is 25% of each store's native units. Recall loses 64 of its 256 sites in every context. For the Map and graph, each context contains only two payload positions. A seeded shuffle selects 60 contexts to lose one of the two, giving 60/240 lost overall. Both questions see the same damage.

Recall retained **225/240** answers and 85/96 different-colour pairs. The Map and graph each retained **180/240** answers and 53/96 pairs. Sleep after damage left all three counts unchanged. After complete erasure followed by sleep all three stores abstained on every question. An abstention counts as a miss. The neural classifier always chooses a colour, so chance guesses can still earn credit.

The second experiment uses corrected facts, ten deterministic mask streams, 120 contexts and both questions each time. Each hit removes half the native units, including any holes. Two-hit branches start with consolidated stores and use the same second mask with or without intervening sleep. Every read must be correct or missing. The benchmark rejects stale or unrelated answers.

| Control | Awake after one hit | Consolidated after one hit | Two hits | Sleep between hits |
| --- | ---: | ---: | ---: | ---: |
| Recall | 1,819 | 2,258 | 1,603 | 2,100 |
| Recall without prototype replay | 1,819 | 2,258 | 1,603 | 2,100 |
| Key-value | 1,200 | 1,200 | 589 | 589 |
| Association graph | 1,200 | 1,200 | 589 | 589 |

Each count is out of 2,400 queries. Recall's survival rose from 75.8% to 94.1% when sleep expanded two copies to four before the first hit. Once damaged, sleep left immediate recall at 2,258. Refreshing the surviving copies improved second-hit retention from 66.8% to 87.5%. Disabling sleep-time prototype replay yielded identical aggregate counts. **Replication and local repair account for this result.** The stores have different physical redundancy and byte costs. Comparing a lost edge, a lost grid cell and a zeroed neural vector cannot isolate the effect of a learned memory rule.

### Measurement limits

| Control | Reads/s | Two-fact contexts/s | Mean JSON bytes | Peak process KiB |
| --- | ---: | ---: | ---: | ---: |
| Recall | 306,654 | 848 | 52,283 | 224,548 |
| Key-value | 2,422,570 | 510,128 | 65 | 80,212 |
| Association graph | 822,339 | 173,165 | 225 | 79,948 |

Each store runs in its own Node process. For each timing condition the script warms up on complete passes of 120 contexts until a pass batch takes at least 40 ms or reaches 1,024 rounds. It then takes the median of five timed batches, including answer checks. A read uses an already populated store. An end-to-end context includes initialisation, two writes and two reads. The JSON report records sample times, rounds, CPU model, Node version, mean two-fact snapshot size, peak working set in KiB and process CPU time. Peak working set includes the JavaScript runtime, probe data and transient allocations. Process CPU time also includes all diagnostics, including a separate copies-only pass for Recall. Neither measures the cost of the isolated model alone. Wall-clock results can vary with other workloads.

## Provenance

The graph module is a byte-for-byte copy of `neuralautomata.com/experiments/recall-labs/association-graph.mjs` from the local source tree. Its SHA-256 is `867389efc0a17afba5486f94bd579f77bf9a80866a838e988e647d0ae569eaf7`. The pilot's grid matches the site's `experiments/recall-conversation/memory/grid.mjs`. Both share the supplied [Apache 2.0 licence](../pilot/original/replay/LICENSE). The new adapters and benchmark live in this folder. No existing experiment or checkpoint is modified.
