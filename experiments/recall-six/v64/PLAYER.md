# Recall 6.4 in ZIPP and SoftN

[Open the local player](http://127.0.0.1:4204/softn/#recall-six-four) · [Download the local app](http://127.0.0.1:4204/downloads/recall-six-four.softn) · [Training and evaluation](README.md)

Recall 6.4 is a local experiment. Recall 6.3 remains the main site's choice. The SoftN download contains the selected writer, the small semantic reader, a tokenizer and the ZIPP WebAssembly SIMD decoder. It runs on the device after loading. Use fictional details.

## Three chats to try

Start in **D Combined**. Choose a starter, press **Send**, then select the next suggestion and send it. Edit any suggestion to continue in your own words. Use **New chat** between examples.

| Starter | Try it | Look for |
| --- | --- | --- |
| Will and Bill | Introduce Will in Hobart and Bill in Darwin. Ask where each lives. Tell Recall about Bill's planned move to Perth and ask again. | Each name should point to a different part of message 1. The plan should leave Bill in Darwin. |
| Just listen | Start with a bad day. Ask for one idea, share a success, change topics and invite a question. | Does the reply respect the latest request? Compare the first draft with any **Instruction repair**. |
| Who has the camera? | Follow a loan through Tuesday and Wednesday, with two unrelated messages in between. Ask why Will handed it over and whether Friday's loan happened. | Open **Inspect**. The Monday and Tuesday statements fall outside the recent text. Look for their highlighted source spans. The Friday plan alone cannot establish that the loan happened. |

A matching draft and reply share one label. When a check changes the text, the original draft and final reply appear together with the reason. **Verified writer** means that the draft passed the evidence check. **Checked from evidence** marks a replacement. A mistaken interpretation can still produce a wrong answer. **Inspect** shows the action, source, literal spans or approved cells, prompt, generated token IDs, omitted exchanges and timing. **Checker only** flags supporting information that the checker could inspect without adding it as a complete proof to the prompt.

## What stays in memory

Each mode has its own chat. **A** uses the writer's recent text. **B** can look up a single field directly in approved memory. **C** uses temporary evidence from the conversation. **D** combines the two sources. **Compare all 4** holds the question and earlier user messages fixed, with “Okay.” in place of each earlier assistant reply. It leaves the conversation unchanged. **Replay** repeats a run without adding an exchange.

The writer receives up to 12 earlier exchanges within 160 input tokens, including the question and role markers. Controlled runs reserve up to 48 tokens for evidence and cues. Replies stop after at most 96 tokens. The reader can examine 64 earlier user messages.

Choose **Review facts** on the two-city message. Uncheck Bill and approve only Will. Start a new chat and compare both questions. Only B and D should have evidence for Hobart. Approve Bill separately, then review “Actually, Will lives in Cairns.” After approval Bill should still be in Darwin. **Forget** removes one fact, **Run sleep** refreshes cells and **Clear workspace** removes saved memory for this app.

The preview uses `com.neuralautomata.recall-six-four`, snapshot schema `recall-six-four/1` and up to 64 saved keys. A raw import uses the SoftN runtime's archive-specific identity. Anyone with access to this browser profile or an exported snapshot can read approved facts. Clearing the workspace leaves exported copies intact.

## Check the local build

From the website repository root, use Node 22.12 or later and Python 3.10 or later with Playwright and Chrome. The optional Python package psutil allows the test to measure browser process memory.

```powershell
npm ci
npm run build
npm run test:recall-six-four
npm start -- 4204
```

Leave the preview running. In a second shell, run each command separately to avoid competing browser sessions during timing.

```powershell
python -B -u tools/six-four-baseline.py --port 4204 --output checks/64/legacy-browser.json
python -B -u tools/six-four-baseline.py --candidate --port 4204 --output checks/64/candidate-browser.json
python -B -u tools/six-four-check.py --port 4204 --output checks/64/browser
python -B -u tools/catalogue-check.py http://127.0.0.1:4204
python -B -u tools/nav-check.py http://127.0.0.1:4204
```

Use a fresh browser output directory for each run. The harness writes per-session JSONL files and screenshots plus `all.json` with raw rows, hashes, timings and status. Pass `--session desktop`, `phone`, `narrow`, `import` or `faults` for an isolated check.

## Local package

The 46,224,834-byte archive has an empty permission set. The writer contains 49,750,400 parameters with per-row int8 matrix weights expanded to float32 for inference. The 15,171-parameter reader runs from an embedded model. The selected writer uses mixed rehearsal and 85% of the learned update. Only one packed writer and one decoder ship. The [decoder](../../recall-chat/native/README.md) allocates 214,499,328 bytes of WASM linear memory.

| Item | SHA-256 |
| --- | --- |
| 6.4 archive | `c4c9831b8b5fa77cc5dea47167ef6edcd824324b7ee14bf7478b1047bd386b28` |
| 6.4 writer | `5af0dc34db68bcbb06c407954d1127ab4e51c6177bc985bd03a99cba63cd9fe7` |
| Reader export | `3b0954a946f44babdf4b631e642effb37630d1905f0aa10d277d49c9e7485583` |
| Parent writer | `867be574415e5e6892d1b63d5fe9b1817b31f0b018d5f5bf2d85bc5d6f7176a2` |
| Tokenizer | `82a4f75e0e840492f5e168b23b9c8a40d80febdcce8d40c0209f6fd06ace7089` |
| Decoder | `2536aed19e2cf76c2ac99ca4434fccefd562cd9c9b34a215cb73b2ffb408f7dd` |
| Unchanged 6.3 archive | `08d81cc315800adf2386b3a5d2eced4be5fdb17df77e472f88618230a1ebcec4` |

To return to the previous app, open [Recall 6.3](http://127.0.0.1:4204/softn/#recall-six-three). Keep its saved workspace separate. To omit the 6.4 app from a site build, move **both** `v64/recall.bin` and `v64/writer.json` to a safe location outside the checkout and rebuild. Restore them together before testing 6.4 again. A partial export fails the build.

## Browser observations

The initial 6.3 session began in a fresh profile with “Will lives in Hobart. Bill lives in Darwin.” In **Compare all 4** every draft put Will in Hobart. C and D rejected the question as unsupported. For Bill, A and B drafted Hobart while C and D drafted and verified Darwin. Review offered Bill's city alone.

Here are examples from the 6.4 **Combined** chats, which use the new reader and writer together. These are small functional checks. They do not isolate the effect of training.

| Message | Raw draft | Displayed result |
| --- | --- | --- |
| Where does Will live? | Will lives in Hobart. | Verified writer |
| Where does Bill live? (after the planned move) | Bill lives in Darwin. | Verified writer |
| That was a rotten day. Just listen. | I’m listening. Take your time. | Unchanged |
| Actually, give me one idea. | Try checking the tyres before your next ride. | Try taking a short break somewhere quiet. |
| Who held the camera after Tuesday’s handover? | Bill | Verified writer |
| Who had it after Wednesday? | May the camera. | May had the camera after Wednesday. |
| Why did Will hand it over? | Because Will was bag has torn. | Because Will’s bag had torn. |
| Did the Friday loan happen? | I don’t know. | That was a plan. I have no evidence it happened. |

The writer still gave “I don’t know.” to both opening camera statements and called the ferry trip “a real achievement.” The reader recovered the transfer evidence for later questions even when the immediate conversational replies were poor.

### Comparison and memory

In the fresh 6.4 comparison all four modes drafted both cities correctly. A showed its unverified text. B withheld the answers because neither city had been approved. C and D verified the cities from separate highlighted spans in message 1. The review preview contained both names. After approving only Hobart, then starting a new chat, B and D verified Will's city. No mode verified a city for Bill. After adding Bill separately and correcting Will to Cairns, both cities survived a reload. After **Forget**, sleep and another reload, Darwin remained and Will's city was unknown.

### How timings were measured

The test ran one Chrome 159.0.8154.113 job at a time on a Windows desktop with an AMD Ryzen 9 9950X3D. It used the SoftN lite runtime, CPU SIMD and greedy decoding. The narrow viewports emulate touch on that same machine. Cold start is elapsed time from local navigation to the ready indicator, including file import where applicable. The test then blocks requests. A reload reopens the local host only while loading.

Each session includes 39 completed generations across D (27) and A, B and C (4 each). A comparison contributes four separate measurements. The deliberate cancellation is excluded. The separate Node run reset the same decoder before every desktop prompt and reproduced all 39 generated token sequences, including the stop token.

The parser figure covers inference over visible text, including a zero in A. Other lookup is preparation minus parser time. First token is measured from the start of generation. Reply tokens per second exclude the stop token and include prompt processing time. Turn time runs from starting one mode through checking and rendering the result. Quantiles use the nearest rank. Memory is one aggregate sample of Chrome child processes per session, which can include shared pages more than once. Background model work was running on the same desktop.

All times are milliseconds. Paired figures show p50 / p95.

| Session | Cold | Parser | Other lookup | First token | Tokens/s | Turn | Chrome RSS (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1366 px | 1104.1 | 6.8 / 46.1 | 14.6 / 36.3 | 338.4 / 1303.7 | 19.47 / 56.42 | 439.2 / 1472.5 | 1122.6 |
| 390 px | 1142.2 | 7.7 / 56.8 | 17.6 / 38.5 | 451.7 / 1537.7 | 15.20 / 37.49 | 617.0 / 1711.1 | 1140.6 |
| 320 px | 1251.3 | 7.5 / 64.1 | 17.8 / 40.3 | 488.9 / 1691.9 | 15.50 / 41.20 | 610.1 / 1913.6 | 1221.4 |
| Imported file, 390 px | 1225.2 | 7.2 / 56.0 | 19.0 / 33.9 | 589.4 / 2051.2 | 13.06 / 34.14 | 729.9 / 2292.2 | 1390.0 |
| All 156 generations | — | 7.2 / 53.0 | 16.7 / 37.4 | 451.7 / 1656.8 | 15.36 / 42.60 | 585.8 / 1853.6 | — |

### Navigation and failure checks

The first navigation trial exposed two problems. Searching for “Recall 6.4” returned four matches because punctuation split the version into two numbers. The twelfth Recall link pushed the menu beyond the available height on a narrow screen. The updated search keeps the decimal together and the menu uses two columns on small screens. The rerun covered all 49 SoftN entries, all 40 Pattern lab entries, keyboard focus, touch and landscape layouts. The catalogue tests passed at 320 and 1366 pixels.

All four final sessions produced matching input IDs, output IDs and replies with zero generation errors or post-load network requests. Each session showed 10 verified drafts, two evidence repairs, one instruction repair, nine unknowns, 13 ordinary conversation replies and four unverified A replies. These counts include repeated prompts and mode comparisons. The learned reader loaded in all 35 eligible generations per session. The app also used grammar and explicit instruction checks. A disabled the reader in its four runs.

The browser checks covered replay, cancellation, 159/160/161-token input limits, selective approval, refusal to save a negated city, a malformed snapshot and removal across reloads. Simulated SIMD rejection disabled generation. A refused write preserved the previous city, a temporary session could export and restore a snapshot, and a corrupted stored snapshot blocked B and D. Clearing the 6.4 workspace preserved the independent 6.3 record.

The first standalone candidate replay hit a Windows console encoding error while printing an arrow in the evidence path. The log now uses UTF-8. The repeated check recorded both questions and both review proposals successfully.
