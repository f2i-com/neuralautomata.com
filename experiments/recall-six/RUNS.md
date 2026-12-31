# Local run record

[Results](REPORT.md) · [Build and test](README.md)

This record describes the original local study. Paths to run outputs and review sheets refer to its separate archive.

## Provenance

Base `cd1d261fa14036727f1c3e584335a58c1ca91308`. Windows build 26300, Ryzen 9 9950X3D, Node 24.19.0, npm 11.17.0, Python 3.11.6, PyTorch 2.11.0+cu128, two local GeForce RTX 5090 devices. The player uses the CPU. The accelerated studies used the packed release decoded into FP32, with no checkpoint substitution.

| SHA-256 input or artifact | Digest |
| --- | --- |
| Packed weights | `5fb0e1eb2b8bdd6d4a503fdc8ca72d39365792e17a65ce2db2a556afa475c691` |
| Tokenizer | `82a4f75e0e840492f5e168b23b9c8a40d80febdcce8d40c0209f6fd06ace7089` |
| WASM | `2536aed19e2cf76c2ac99ca4434fccefd562cd9c9b34a215cb73b2ffb408f7dd` |
| Original Recall Chat, 46,044,029 bytes | `cba94e3c080dd7982f3f5a823b41a62e8afe65b7e879c4fb4bc16f893d955ef2` |
| Final Recall 6, 46,069,886 bytes | `0262bef58b0c313437cace21a9089f7af0fa521d5d38efe51cadff20ad09d2ee` |
| Frozen split | `a61ab551601cca87612e473393dfc8567370fc19277d84db87fc26b164443263` |

The local archive outside the site has `../recall5-runs/v6/language/full-individual/final.pt` (199,042,942 bytes, SHA-256 `84355990bf18ed17a20943e08cb50b655c534bf9d04f2d2e7c3ca340e59c9f2f`), earlier evaluation and human challenge directories under `v6/{eval,blind,human}` and tokenised chat and prose under `v2/data`. These assets were inventoried separately. The new tests do not consume or distribute them.

## Completed stages

1. **Baseline.** Recorded initial status and commands (`baseline.txt`) before editing. Ran `npm ci`, `npm run build`, `node tools/check-chat.mjs`, `npm start` and the released offline player (`released-player.txt`). npm warned about the pending esbuild install-script policy. Installation and all baseline checks succeeded. The original check retained 16 greedy choices, 65,536 logits and a maximum error of 0.00001907349.
2. **Player shell and isolated capabilities.** Built the single-writer shell, followed by B, C and D. Unit results (`unit-release.log`) cover four released-player matches on both prompt and output IDs, real standalone generations, 86 language examples, consent, capacity, duplicate approval, damaged replicas, stale proposals, interrupted persistence, negative claims, roles, forbidden providers, reversed order and hidden swaps. Tested 159, 160 and 161 input tokens, the 96-choice stop and distinct empty, timeout, error and cancellation paths. Boundary fault injection supplements real generation. The full run reached 96 choices.
3. **Frozen study.** Ran `node experiments/recall-six/eval/test.mjs`, the portable smoke suite, CUDA parity, then `npm run eval:recall-six -- --full --backend torch --device cuda:0 --out ../recall6-work/eval/study`. Batch size 64. On 96 development rows WASM and CUDA matched all greedy IDs and prompt IDs. Maximum candidate mean-loss difference was under 0.0000044. Audit (`eval/study/audit.json`) and replay (`eval/study/runtime-recheck.json`) accompany the raw rows. The separate sampling command was `node experiments/recall-six/sample.mjs ../recall6-work/eval/study cuda:1`. Earlier partial directories are excluded. The frozen report records an intermediate package size of 46,069,847 bytes. Use the final digest above for the corrected player.
4. **Selector.** Ran the CPU training smoke, interruption and reload checks, then `npm run train:recall-six -- --full --device cuda:1 --out ../recall6-work/selector/full`. Verified six paired runs, JavaScript parity and identical resumed results (`selector/full/results.json`). Local checkpoints remain in that directory. No learned selector was put into the app.
5. **Integration.** Ran npm test (`npm-test.log`), navigation, catalogue, original writer check (`original-parity.log`), final browser matrix (`player/final/browser.json`) and a clean-source rebuild. The missing IndexedDB worker was added from the matching SDK. The packager excludes unused recurrent dependencies. The check on an isolated base plus source overlay used `npm ci --offline` from the local npm cache. The WASM smoke (`clean/smoke.log`) completed 96 rows and 96 reverse replays. The final clean build (`clean/final-test.log`) reproduced both archive digests and passed unit, fixture and release checks.
6. **Timing.** Sequential Node SIMD took 109 ms to initialise. For 20 successful generations with 14–30 input tokens, median and p95 were 242/433 ms to first token, 455/561 ms per turn, 2.08/3.04 ms for resolution and 64.1/72.8 generated tokens per second. See Node timings (`dev/measurement.json`) and [separate 16-turn browser measurements](PLAYER.md#timing-and-limits). WASM reserves 214,499,328 bytes. The Chrome process estimate includes other browser memory. Peak app-only memory was unavailable.

## Remaining work

Blind ratings, a fresh independently authored language challenge and a separate desktop SoftN release check remain open. Preview and imported bytes were tested in the same SoftN 0.0.70 runtime. [Reproduction notes](eval/README.md) describe the post-study fix and how to rerun it. Use the raw frozen records for primary reporting. The replay is a regression check.
