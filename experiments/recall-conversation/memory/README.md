# What does the memory grid learn?

Each time a person teaches a fact, the grid learns a position for the **subject and relation**. For example, “Nora / repairs / bicycles” and “Nora / plays / cello” share a subject. “Ravi / repairs / watches” shares the relation. Training makes it more likely that either will occupy a nearby neighbourhood.

The grid works on triples supplied by the surrounding app. The language interface decides which text belongs in each slot. This study measures the storage layer directly. It does not assess the interpretation of English, the truth of a claim, or the meaning of synonyms.

## Three separate effects

1. **Placement.** In 64 seeded worlds, 60.6% of neighbouring occupied tile pairs on the learned map shared a subject or relation. With frozen prototypes that fell to 25.5%, and with random placement to 26.0%.
2. **Routing.** After edits and sleep, the learned map picked the right cell first on 3,072 of 3,072 queries. Expanding to the same number of copies without replay gave 2,891 first choices. Every method found the correct undamaged answer when allowed to check labels and continue searching.
3. **Survival.** Losing half the cells left 2,298 of 3,072 facts readable with two copies and 2,864 with four. Redundancy provides this protection. Learning a position alone does not reconstruct a value.

## How the grid changes

[The implementation](grid.mjs) is an online competitive neural map coupled to an explicit store for literal text. It has 256 units on a 16 × 16 torus. The left and right edges connect, as do the top and bottom. Each unit learns a 64-component prototype, giving 16,384 adaptive scalar weights. No predefined field numbers or external service are needed.

- A subject and a relation each contribute 32 components. Signed character trigrams and a whole-label feature are hashed into each channel. Case, repeated spaces and Unicode canonical variants are normalised for comparison. This fixed feature encoder can give similar vectors to unrelated text. The map learns how to organise these vectors from experience.
- A new key competes for the nearest eligible prototype by squared Euclidean distance. A winning cell reserves its 2 × 2 tile. Initially it and its horizontal partner hold the current value. A correction replaces **all** remaining copies in the same operation and advances the generation. A lost key can be taught again. Up to 64 distinct keys can be registered, including keys whose values were lost.
- Each update moves prototypes toward the incoming vector within a radius of three cells. The winning association learns strongly, free neighbours move less with distance and unrelated occupied units learn slowly. The update is `w ← normalise(w + α(x − w))` with components rounded to integers on a radius-127 sphere. The implementation stores those integers in JavaScript arrays.
- Reading ranks surviving cells by learned distance. It checks the exact canonical key and current generation before returning a value. This verification can continue beyond the first candidate. A metric like first-choice accuracy therefore measures ranking quality. Ranking currently scores every occupied unit, so fewer wrong first choices do not guarantee lower latency.
- The key directory retains spellings, feature vectors and generations. Values exist only in occupied records in the grid. A bounded queue stores up to the last 512 **key references** without their old values. The UI can scan the grid once for a fact list. A lookup for a missing or completely erased key returns `null`.

## Sleep and erasure

A sleep pass looks for current evidence in each local tile, fills unused cells and repairs destroyed copies. All donor choices use the pre-pass state. Every other cell in a 2 × 2 tile is an immediate horizontal, vertical or diagonal neighbour. The layout limits the effect of one key on another. A completely erased tile supplies no value.

Sleep also consolidates repeated references, prioritises recently touched keys, then rehearses each surviving association for two competitive updates. This tunes prototypes in place. It clears the queue. The experiment’s 72 writes include two edits each to 12 keys. Sleep merges 24 duplicate references and rehearses 48 current keys. More copies can increase snapshot size, even though the replay queue becomes empty. The app controls when this pass runs.

Damage samples a fixed number of distinct sites from the entire grid, including empty sites, using a seeded shuffle. It zeroes selected prototypes and removes their records. Sleep can reinitialise a blank unit for later use. Reading a lost value requires fresh evidence. The directory can still show which keys were lost. Erasure in this experiment concerns current in-memory values. It is not a secure deletion procedure for browser storage, external backups or earlier exported snapshots.

## Paired measurements

Each world contains all 48 combinations of eight people and six arbitrary relations, with independent shuffled teaching order. The generator draws from 24 possible labels of each kind. The same data, initial prototypes and edits are used across controls. The four methods share the exact label check. Timing, syntax and world knowledge do not affect the score.

| Method | First after teaching | First after edits | First after sleep | Related neighbouring tiles |
|---|---:|---:|---:|---:|
| Learned map with replay | 2,950 | 2,906 | 3,072 | 6,174 / 10,194 |
| Same map with copy expansion only | 2,950 | 2,906 | 2,891 | 6,174 / 10,194 |
| Nearest frozen prototype | 1,606 | 1,606 | 1,402 | 2,339 / 9,179 |
| Random placement, frozen prototypes | 68 | 68 | 74 | 2,382 / 9,153 |

Each first-choice column has 3,072 trials per method. The placement measure counts each adjacent pair of occupied 2 × 2 tiles once, including diagonals and wraparound. Separate placements produce different numbers of adjacent pairs. A related pair shares a subject or relation. The copies-only control has identical pre-sleep weights and identical post-sleep cell contents to the learned map. Only its prototype replay is disabled.

| Erased sites, rounded to whole cells | Two copies retained facts | Four copies retained facts |
|---|---:|---:|
| 10% | 3,045 | 3,072 |
| 30% | 2,820 | 3,049 |
| 50% | 2,298 | 2,864 |
| 70% | 1,602 | 2,355 |
| 90% | 596 | 1,081 |
| 100% | 0 | 0 |

Every row starts from the same pre-damage states in each world. Within a world, both conditions receive identical masks. The masks for different damage levels use nested prefixes of the same shuffle. Survival counts are out of 3,072. After each hit, the benchmark verifies the surviving entries against the latest writes. No erased value returns merely by replaying its key.

For a **second hit**, we cloned the four-copy state after 50% erasure. In one branch sleep replenished 5,327 cells across the 64 worlds. Both branches still had 2,864 readable facts immediately before the second 50% erasure. The same new mask left 2,674 readable with repair and 2,089 without it. Physical damage concentrated on a whole tile can defeat all four copies at once. The test models scattered erasure and leaves the key directory intact. It does not test adversarial corruption, a missing directory or real device failure.

## Reproduce offline

Run from this folder with Node 24. The runtime has no Node dependency. The small scripts use Node for file access and assertions.

```sh
node test.mjs
node benchmark.mjs
```

[The tests](test.mjs) cover arbitrary labels, corrections, missing values, damaged snapshots, erasure, relearning and full capacity. [The benchmark](benchmark.mjs) regenerates all 64 worlds and compares the complete measurements with [the recorded results](results.json), including every per-world count. The optional `--write` argument replaces this record. Scores are paired and correlated within worlds. They describe this generator and these seeds.
