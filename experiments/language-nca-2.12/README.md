# Language NCA 2.12 — Informative Clarification Under Competing Lessons

Controlled multi-turn clarification experiment built as an isolated sibling of frozen [`experiments/language-nca-2.9/`](../language-nca-2.9/) (all 143 release checksums untouched) and [`experiments/language-nca-2.10/`](../language-nca-2.10/) (untouched).

## Headline Locked Findings (60-Dialogue Blind Reserve, 6 Categories × 10)

Evaluated once after sealing [`eval/lock.json`](eval/lock.json) (22 SHA-256 digests; `eval/reserve212.json` authored blind by `exp-212-author`, SHA-256 `1502c3a61f54f81489d2d3c3dc2bd7fac58a86e1969aa41f2c7a5d01c3016d1f`):

| Policy | Whole-Dialogue Pass | Correct Source (All /30) | Ambig. Resolved (/20) | Mean Turns (All / Amb) | Unnec / Repeat Qs | Unans. Ambig (/20) | False Act. (/60) | Constr / Safety Viol. |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Frozen 2.9 Baseline | 14/60 (23.3%) | 3/30 | 1/20 | 1.000 / 1.000 | 21 / 13 | 19/20 | 2/60 | 2 / 3 |
| Quiet Fallback (2.10) | 21/60 (35.0%) | 4/30 | 3/20 | 2.000 / 2.333 | 0 / 0 | 17/20 | 2/60 | 0 / 0 |
| Forced Choice (Top-1) | 21/60 (35.0%) | 8/30 | 7/20 | 1.125 / 1.143 | 0 / 0 | 6/20 | 13/60 | 0 / 0 |
| **2.12 Clarification** | **35/60 (58.3%)** | **13/30** | **12/20** | **2.308 / 2.417** | **0 / 0** | **8/20** | **2/60** | **0 / 0** |

- **Paired dialogue bootstrap 95% CIs (2,000 draws, seed 29):**
  - Whole-dialogue pass vs. Quiet Fallback: **+23.3 pp** `[+13.3, +33.3]`; vs. Forced Choice: **+23.3 pp** `[+13.3, +33.3]`; vs. Frozen 2.9: **+35.0 pp** `[+21.7, +48.3]`.
  - Ambiguous source resolution vs. Quiet Fallback: **+45.0 pp** `[+25.0, +65.0]`; vs. Forced Choice: **+25.0 pp** `[+0.0, +50.0]`.
  - False activations vs. Forced Choice: **−18.3 pp** `[−28.3, −10.0]` (`2/60` vs. `13/60`; `0/50` across Categories 2–6).
- **16/16 (100%)** clarification questions extracted distinguishing contrast terms from both competing lessons, with **0** unnecessary questions, **0** repeated questions, **0** constraint violations (`10/10` pass on `constraint_blocked`), and **0** safety or memory-write violations (`10/10` pass on `negative_or_action`).

## Quick Start & Reproducible Commands

All commands run 100% offline on CPU from `experiments/language-nca-2.12/` with Python 3 and Node.js 24:

```sh
# 1. Full offline verification (frozen 2.9 checksums, 2.12 tests, locked study hash, study212.html hash + offline check, CLI demo)
python3 -B -X utf8 verify212.py

# 2. Run the interactive CLI demonstration (3-policy comparison + interruption + restart + constraints + safety)
node demo.cjs

# 3. Run unit, persistence, undo, interruption, constraint, isolation & safety tests
node --test tests/test212.cjs

# 4. Independently verify the locked 60-dialogue blind evaluation
node eval/study212.cjs --verify

# 5. Open the deterministic offline interactive study explorer in any browser
open study212.html
```

## Key Files

| File | Role |
| --- | --- |
| [`PROTOCOL.md`](PROTOCOL.md) | Pre-registered research question, blind split, SHA-256 reserve digest, policies, endpoints, and stopping rule |
| [`METHOD.md`](METHOD.md) | Architecture, exact locked results, paired 95% CIs, post-hoc root-cause audit of all 25 misses, and limitations |
| [`eval/lock.json`](eval/lock.json) | 22 pre-run SHA-256 digests sealing decision code, protocol, and blind reserve prior to opening reserve |
| [`chat/clarify212.js`](chat/clarify212.js) | Dual-route ambiguity detector, contrast-aware question generator, follow-up resolver, interruption/constraint/safety guards |
| [`chat/worker212.js`](chat/worker212.js) | Local reversible multi-turn worker (`LanguageNCA-Chat-212`) implementing `clarify_212`, `forced_choice`, and `quiet_fallback` |
| [`chat/runtime212.cjs`](chat/runtime212.cjs) | Node runtime loading frozen 2.9 + 2.10 + 2.12 modules cleanly |
| [`eval/embed212.cjs`](eval/embed212.cjs) | Collision-safe MiniLM embedding cache keyed by SHA-256(dataset + `context.js` + `context-weights.js`) |
| [`eval/dev212.json`](eval/dev212.json) · [`eval/reserve212.json`](eval/reserve212.json) | Open 12-dialogue dev set and independently authored 60-dialogue blind reserve |
| [`eval/study212.cjs`](eval/study212.cjs) | Locked evaluation harness with paired dialogue bootstrap 95% CIs (2,000 draws, seed 29) |
| [`results/summary212.json`](results/summary212.json) · [`results/study212.json`](results/study212.json) | Locked aggregate summaries and per-dialogue traces across all 4 policies |
| [`study212.py`](study212.py) · [`study212.html`](study212.html) | Deterministic zero-network interactive study viewer |
| [`tests/test212.cjs`](tests/test212.cjs) · [`demo.cjs`](demo.cjs) · [`verify212.py`](verify212.py) | Unit/safety/reversibility tests, CLI demo, and end-to-end verifier |
