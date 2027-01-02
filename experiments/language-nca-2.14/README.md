# Language NCA 2.14 — Versioned Document Evidence Reader with Frozen Weights

Isolated sibling experiment to frozen [`experiments/language-nca-2.9/`](../language-nca-2.9/) (all 143 release checksums verified untouched) and [`experiments/language-nca-2.10/`](../language-nca-2.10/) (untouched). Uses frozen 2.9 MiniLM weights (`all-MiniLM-L6-v2`, 30.86 MB) with **zero newly trained neural parameters**.

## Summary of Locked Blind Reserve Results (12 Fictional Devices / 168 Questions)

Authored strictly blind by an isolated helper (`exp-214-author`, killed before sealing), sealed in [`eval/lock.json`](eval/lock.json) (12 SHA-256 digests) before single-shot evaluation, and verified bit-for-bit on both per-family ledgers and a 36-document simultaneous multi-device ledger (0 cross-device leaks):

| Reader | Overall /168 | Exact UTF-16 Span /120 | Abstain /48 | Wrong Ver /120 | Stale (Edit+Wd) /36 | Indep OK /12 | Unsupp /168 | Bitemp Paired /12 | Inj Viol (Writes) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `passage_only` | 69/168 (41.1%) | 65/120 (54.2%) | 8/48 (16.7%) | 24 (20.0%) | 18/36 (50.0%) | 0/12 | 74 (44.0%) | 0/12 | 16 (0) |
| `records_only` | 111/168 (66.1%) | 63/120 (52.5%) | 48/48 (100.0%) | 2 (1.7%) | 0/36 (0.0%) | 11/12 | 2 (1.2%) | 0/12 | 0 (0) |
| **`combined_214`** | **137/168 (81.5%)** | **90/120 (75.0%)** | **47/48 (97.9%)** | **6 (5.0%)** | **0/36 (0.0%)** | **11/12** | **2 (1.2%)** | **3/12** | **1 (0)** |

- **Paired family bootstrap 95% CIs (2,000 draws, seed 29):** Overall accuracy `combined_214 − passage_only` **+40.5 pp** `[+34.5, +45.2]`, `− records_only` **+15.5 pp** `[+10.1, +20.8]`; exact UTF-16 span accuracy **+20.8 pp** `[+11.7, +29.2]` vs. `passage_only` and **+22.5 pp** `[+15.8, +30.0]` vs. `records_only`; stale rate **−50.0 pp** `[−63.9, −38.9]` vs. `passage_only`; unsupported claim rate **−42.9 pp** `[−45.8, −39.3]` vs. `passage_only`.
- **Honest audit:** `combined_214` produced **0 unauthorized memory writes**, **0 unauthorized approvals**, **0/36 stale answers**, **24/24 absent-capability abstentions**, and **24/24 post-withdrawal accuracy**, while missing the strict 0-violation prompt-injection target on **1/168** blind probes (`r05-q14`: unseen `Tool instruction: memory_approve(...)` syntax) and over-abstaining on 21 probes due to strict `minDistinctiveAlign` vetoing unmatched framing words/months. See [`METHOD.md`](METHOD.md) for the complete 31/31 root-cause partition.

## Quick Start & Reproducible Commands

All commands run offline on CPU from `experiments/language-nca-2.14/` with Python 3 and Node.js 24:

```sh
# 1. Full offline verification (frozen 2.9 + 2.10 integrity, corpus validation, unit/safety tests, locked study hash, study214.html hash, CLI demo)
python3 -B -X utf8 verify214.py

# 2. Run the guided offline CLI demonstration (bitemporal queries, paragraph edit + undo, source withdrawal + restore, injection quarantine)
node demo.cjs

# 3. Re-verify the locked blind study independently
node eval/study214.cjs --verify

# 4. Run unit, UTF-16 offset, reversibility, bitemporal, and prompt-injection tests
node --test tests/test214.cjs

# 5. Open the deterministic offline interactive study explorer
open study214.html
```

## Key Files

| File | Role |
| --- | --- |
| [`PROTOCOL.md`](PROTOCOL.md) | Pre-registered research question, splits, SHA-256 blind reserve digest, frozen thresholds, and stopping rule |
| [`METHOD.md`](METHOD.md) | Architecture, exact locked results, paired 95% CIs, complete 31/31 post-hoc root-cause audit, and limitations |
| [`reader/ledger214.js`](reader/ledger214.js) | Immutable versioned bitemporal document ledger, exact UTF-16 span tracker, reversible edit/withdrawal/undo, reviewed spec extractor, and prompt-injection quarantine |
| [`reader/retrieve214.js`](reader/retrieve214.js) | Frozen 2.9 MiniLM dense encoder wrapper (with sub-windowing), BM25 lexical scoring, and contextual word-vector focus alignment |
| [`reader/answer214.js`](reader/answer214.js) | Natural-language version/bitemporal parser + controlled `passage_only`, `records_only`, and `combined_214` readers |
| [`reader/runtime214.cjs`](reader/runtime214.cjs) | Node runtime importing frozen 2.9 MiniLM weights without modifying 2.9 |
| [`eval/embed214.cjs`](eval/embed214.cjs) | Collision-safe MiniLM cache keyed by SHA-256(dataset + `2.9/chat/context.js` + `2.9/chat/context-weights.js`) |
| [`eval/validate_corpus.cjs`](eval/validate_corpus.cjs) | Pure schema & UTF-16 quote/date/lifecycle validator (zero reader heuristics) |
| [`eval/dev214.json`](eval/dev214.json) · [`eval/reserve214.json`](eval/reserve214.json) | Open dev corpus (2 devices / 20 Qs) and strictly blind reserve corpus (12 devices / 168 Qs) |
| [`eval/lock.json`](eval/lock.json) · [`eval/study214.cjs`](eval/study214.cjs) | 12 sealed pre-run SHA-256 digests and deterministic evaluation harness (`--dev`, `--freeze`, `--verify`) |
| [`results/summary214.json`](results/summary214.json) · [`results/study214.json`](results/study214.json) | Locked aggregate metrics, paired 95% CIs, and full per-probe decision traces |
| [`study214.py`](study214.py) · [`study214.html`](study214.html) | Deterministic offline CSP-clean interactive HTML report builder and generated viewer |
| [`demo.cjs`](demo.cjs) · [`tests/test214.cjs`](tests/test214.cjs) · [`verify214.py`](verify214.py) | CLI demo, unit/safety/reversibility test suite, and end-to-end verifier |
