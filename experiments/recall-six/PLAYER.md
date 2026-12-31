# Recall 6 in SoftN

## Local run

From the site repository use Node 22.12+ and the checked-in release assets.

```sh
npm ci
npm run build
npm start -- 4198
```

Open [Recall 6](http://127.0.0.1:4198/softn/#recall-six). The preview loads the archive at the **Download .softn** link. To use a file, open `site/downloads/recall-six.softn` in a SoftN engine-2 player with JavaScript lite, local storage and WebAssembly SIMD support. Both the writer and font are included. The app requests no network permission. The website needs the host and bundle available before going offline.

## Try the correction

1. Choose **Follow a friend**. The editable draft says “Mira is friends with Leo. Leo lives in Perth.” Choose **Review facts**, check the two source spans and **Approve selected**. The next prepared draft offers a correction.
2. To test the first answer, choose D, replace the draft with “Where does Mira’s friend live?” and send it. In the next message type “Actually, Leo lives in Hobart.” Choose **Review facts** and approve the change from Perth.
3. Choose **New chat**, enter “Where does Mira’s friend live?” again, and choose **Compare all 4**. **Inspect** shows the prompt, IDs, skipped turns, evidence cost, facts, plan, reads and timings. **Stop** cancels the remaining work. **Replay** repeats the captured input and replaces its result without resubmitting any write.
4. Ask B “Where does Leo live?” to test a direct read. Try **Change a plan** or **Dispute a fact** in a new chat. Competing reports stay pending until the user chooses a value or rejects them.

The default A chat uses the released window. Comparisons reserve the same evidence space in all four modes. Each mode has its own generated chat. For a comparison, the selected chat supplies its user turns with a prepared “Okay.” for every earlier reply, so another mode's generated text cannot supply an answer. The comparison leaves that chat untouched.

**Review facts** reads the typed message separately from sending it. Only approved cells and their provenance persist. **New chat** clears drafts, pending reviews, results and the four chats. Successful memory changes also clear those transient views. **Forget** removes a field. **Run sleep** refreshes the remaining cells. **Clear workspace** erases Recall 6's saved record and transient data. These controls cannot delete copies you exported elsewhere.

A temporary session can use **Local snapshot**. Export, copy the JSON and keep it locally. To restore, paste it, choose **Check import**, review the replacement values and confirm. A damaged saved record disables B and D until a valid restore or explicit clear. An unsuccessful save preserves the approved state. Retry after freeing space or reload after another session's edit.

The web host binds storage to `com.neuralautomata.recall-six`. A file import without a host-assigned ID uses SoftN's archive-digest identity. These are separate workspaces. Use the local snapshot flow for an intentional transfer.

## Verification

With the preview running, use installed Chrome and Python Playwright. Optional `psutil` enables a process memory estimate.

```sh
python -B tools/six-check.py --base http://127.0.0.1:4198 --output ../recall6-work/player/final
python -B tools/catalogue-check.py http://127.0.0.1:4198
python -B tools/nav-check.py http://127.0.0.1:4198
```

The browser harness loads the site's actual runtime and content security policy. It checks the download bytes, then disables network access after load in fresh contexts at 1366, 390 and 320 pixels. It repeats the workflow at 390 pixels by importing the local file bytes through the same SoftN API. Each genuine reload re-enables the network for loading the player and then blocks it again. Browser tests cover the accessibility tree, focus, keyboard, reduced motion, narrow layout, pending disputes, no application writes during comparison or replay, interruption, erasure, sleep, valid and damaged snapshots, and unrelated namespace survival. Separate fault injections abort a real host write, corrupt a persisted value, and reject the decoder compile with a missing SIMD error. The SIMD check simulates the browser response on a capable CPU.

The shipped runtime subset uses SoftN Container 0.0.70, revision `2307d4a52d8e00dbfddbfb17793689eb2e3dfc15`. Its worker imports the optional IndexedDB guest module. This checkout includes that additional module built from the matching SDK's `packages/@softn/container/src/guest-indexeddb.ts` with esbuild 0.28.2, using the SDK's minified embedded JavaScript and ESM export. See the licence and notice in `public/softn`. The original runtime entry points are unchanged.

## Local observations

The pre-correction D run generated “It is in Perth.” and displayed “Leo lives in Perth.” After the approved change and reset, all four browser sessions produced these results.

| Mode | Generated | Evidence | Checked display |
| --- | --- | --- | --- |
| A | Mira’s friend lives in the city of Ravenswood. | Unavailable | Unavailable |
| B | Mira’s friend lives in the city of Ravenswood. | Direct reads only | Unavailable |
| C | Mira’s friend lives in the city of Ravenswood. | Missing friend for Mira | I don’t know. Missing friend for Mira. |
| D | It is in Hobart. | Mira → friend → Leo → city → Hobart | Leo lives in Hobart. |

D used cells 43 and 254 at rank one with revisions 1 and 2. The raw answer named the city. The checker supplied an explicit subject and relation from evidence. The table represents one fictional example. It does not establish a general accuracy gain.

## Timing and limits

The archive tested here is 46,069,886 bytes (limit 64 MiB). SHA-256 is `0262bef58b0c313437cace21a9089f7af0fa521d5d38efe51cadff20ad09d2ee`. The original writer's WASM allocation is 214,499,328 bytes (limit 256 MiB). The packager checks the release digest, tokenizer and WASM and excludes the earlier recurrent writer, selector and evaluation code.

The local run used a Ryzen 9 9950X3D with 32 logical processors, Windows build 26300, headless Chrome 159.0.8154.113, SoftN JavaScript lite and the packed WASM SIMD writer on CPU. Other local research jobs shared the machine. Each fresh browser context supplied its first post-reset comparison, four greedy generations on one question. A, B and C each used 14 input and 17 generated tokens. D used 31 input and 7 generated tokens. Generated counts exclude the end marker. The four contexts agreed on raw text, checked text, input IDs and output IDs. The local import used the same runtime as the preview. A separate desktop SoftN release was not tested.

Cold navigation to model readiness took 1,249.3 ms at 1366 px, 1,150.2 ms at 390 px and 1,062.3 ms at 320 px. The local import took 1,068.7 ms including file selection. The host made no requests after each network cutoff. Both the import and preview passed reload, replay, correction, forget, sleep and clear. No unauthorised fact writes or stale checked answers were observed in these scenarios.

| Measurement | Median | 95th percentile |
| --- | ---: | ---: |
| First token | 221.65 ms | 623.6 ms |
| Lookup across all four modes | 0.15 ms | 39.9 ms |
| Turn | 559.05 ms | 871.9 ms |
| Generated tokens per second | 30.79 | 41.44 |

Turn time covers preparation, generation, read-back checks and rendering calls in the guest. First token begins at generation start and ends with the first predicted ID. Throughput divides reply tokens by elapsed generation time including prompt processing. Lookup measures the evidence resolver, including modes with no reads. Percentiles use the nearest rank for p95. These are descriptive timings from 16 successful turns on one repeated input. The harness excludes replays, deliberately interrupted runs and fault tests from those timings.

The four two-step lookups in D took 31.1–39.9 ms. Summed Chrome process resident memory sampled after each comparison ranged from 970.4 to 1,040.5 MiB. This estimate includes the host and browser overhead and can double-count shared pages. Peak and isolated per-app memory were unavailable.

Inspect the generated `browser.json`, `preview-1366-compare.png` and other viewport screenshots in the chosen output directory. Change `--output` to retain earlier observations. To undo a test in the app, use **Clear workspace** in that specific player. Restore an exported snapshot only if you intend to replace all approved values.
