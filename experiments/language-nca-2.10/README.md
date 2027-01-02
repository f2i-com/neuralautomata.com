# Language NCA 2.10 — Event Identity vs. Response Preference

Controlled follow-up experiment built as an isolated sibling of frozen [`experiments/language-nca-2.9/`](../language-nca-2.9/) (which remains untouched; all 143 release checksums verified).

## Quick start & reproducible commands

All commands run offline on CPU from `experiments/language-nca-2.10/` with Python 3 and Node.js 24 (no GPU, external API, or model download required):

```sh
# 1. Full offline verification (frozen 2.9 checksums, 2.10 tests, 2.9 controller compatibility, locked study hash, study210.html hash, CLI demo)
python3 -B -X utf8 verify210.py

# 2. Run the guided CLI demonstration (or compare any two custom phrases)
node demo.cjs
node demo.cjs --compare "I missed my train this evening." "I missed my train last night."

# 3. Launch the local offline interactive web lab at http://127.0.0.1:4210/
node demo-server.cjs

# 4. Open the offline interactive study explorer directly in a browser
open study210.html

# 5. Re-verify the locked evaluation independently
node eval/study210.cjs --verify
node --test tests/test210.cjs
```

## Key files

| File | Role |
| --- | --- |
| [`PROTOCOL.md`](PROTOCOL.md) | Pre-registered research question, splits, SHA-256 reserve digests, thresholds, endpoints, and stopping rule |
| [`METHOD.md`](METHOD.md) | Architectural design, exact locked results, ablations, post-hoc error audit, and limitations |
| [`HANDOVER-2.10.md`](HANDOVER-2.10.md) | Next-researcher handover (commit, hypothesis, exposed data, failures, working directory, next question 2.11) |
| [`eval/lock.json`](eval/lock.json) | 20 pre-run SHA-256 digests sealing decision code, protocol, and blind reserve prior to evaluation |
| [`chat/pair210.js`](chat/pair210.js) | Comparative event-identity vs. reusable-preference guard checks (frozen 2.9 MLP weights unchanged) |
| [`chat/meaning210.js`](chat/meaning210.js) | Scope-aware semantic matcher (`scope: "event"` vs `"situation"`) |
| [`chat/controller210.js`](chat/controller210.js) | Controller honouring approved personal social preferences ahead of generic social defaults |
| [`chat/worker210.js`](chat/worker210.js) | Local reversible store wrapper (`LanguageNCA-Chat-210`) with reversible `setLessonScope` and `teachMeaning` |
| [`eval/embed.cjs`](eval/embed.cjs) | Collision-safe embedding cache keying on SHA-256(dataset + `context.js` + `context-weights.js`) |
| [`results/summary210.json`](results/summary210.json) · [`study210.html`](study210.html) | Locked aggregate metrics, paired 95% CIs, and interactive offline trace explorer |
| [`demo.cjs`](demo.cjs) · [`demo-server.cjs`](demo-server.cjs) | Runnable CLI and local offline browser demonstration |
