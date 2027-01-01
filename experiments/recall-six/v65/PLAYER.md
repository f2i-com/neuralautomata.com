# Recall 6.5 in SoftN

[Compact](http://127.0.0.1:4205/softn/#recall-six-five) · [249M Q4](http://127.0.0.1:4205/softn/#recall-six-five-large) · [249M Ternary](http://127.0.0.1:4205/softn/#recall-six-five-ternary) · [Study](README.md)

Each experimental app includes one real packed writer, the separate 15,171-parameter reader, the tokenizer and a ZIPP WebAssembly SIMD decoder. Each works locally after loading and declares zero permissions. The model switcher opens a new workspace. Only facts that you review and approve can persist. Use fictional messages. An explicit snapshot is readable by anyone who has a copy. Clearing the workspace leaves exported copies alone.

## Three short comparisons

Start with D Combined. Pick a starter, choose **Send**, then use the next suggestion. Each line is editable. Start a **New chat** between examples. Try all three writers with the same wording. Read the draft first, then the checked reply. **Inspect** reveals the input and evidence.

| Starter | What to check |
|---|---|
| Noël and Zoë | Ask where Noël lives, then “And Zoë?” All three writers gave Hobart for Noël and Darwin for Zoë. Check the highlighted source for each. |
| Listen, then help | Ask for listening, one gardening idea, then a question about a photo. All three writers obeyed the listening request and asked about the photo. |
| Follow a friend | Change Leo’s city and ask where Mira’s friend lives. All three writers gave Hobart and the reader showed both supporting statements. |

**Watch the advice turn.** Compact and Ternary drafted “Try growing one herb in a pot.” Q4 drafted “Take care! Thanks for chatting.” The instruction repair replaced all three with “Try marking the sunniest spot in your garden before choosing a plant.” This fixes one off-topic answer and also overwrites two useful replies. All three substitutions are labelled as instruction repairs. Nine scripted turns are a functional check. See the separate benchmark for accuracy.

## What ships

| Edition | Writer parameters | Packed weight bytes | Archive bytes | WASM linear memory bytes |
|---|---:|---:|---:|---:|
| Compact | 49,750,400 | 50,050,848 | 46,228,667 | 214,499,328 |
| Q4 | 249,073,920 | 132,449,280 | 93,317,411 | 170,262,528 |
| Ternary | 249,073,920 | 62,546,944 | 56,542,304 | 172,752,896 |

Compact uses the existing int8 release decoder. Q4 stores 4-bit weights in groups of 128 with one float32 scale per group. Ternary uses three weight values in the inner linear layers and int8 embeddings. Both larger decoders read compressed weights and use floating-point arithmetic. The player batches prefill in groups of up to 32 tokens and decodes each new token separately. The same 160-token input and 96-token reply limits apply.

The compact and ternary builds fit within 64 MiB. Q4 needs an extended SoftN host budget of 128 MiB for its archive and expanded files. The embedded player supports this and limits the increase to that app. Q4 writes two contiguous chunks of 66,224,640 bytes to the decoder. An external host with a strict 64 MiB cap may reject this edition. All three builds have distinct app IDs and share a 6.5-only snapshot schema. No automatic migration occurs. Older releases retain their own IDs.

| App | Archive SHA-256 |
|---|---|
| recall-six-five | 787a74a18befc0a45b822ae53814dad3db864458508e81b5fe3e8c3b5187414b |
| recall-six-five-large | 0abb41b04a8fc33812c553b356273d597f68c41488898acfd7455e4c79c37238 |
| recall-six-five-ternary | a6dc02fe244950bd222fcb3a8f24eb41edf15f5fbb54bfafb4fb5988c3294731 |

## Browser evidence

On the final builds, Chrome 159.0.8154.113 on Windows ran 9 turns per app at 1366 px and replayed all 9 from each imported archive at 320 px for Compact and Ternary and 390 px for Q4. All 27 desktop token sequences matched independent Node WASM replay, with the same outputs across 54 browser generations. Each session blocked network access after load. All three editions rejected “Which city is home to me” with and without a question mark as a saved-fact proposal. A separate 320 px switcher check approved a different city for Alex in each app, then reloaded all three workspaces to confirm separation. The browser suite also tested failed saves, corrupted snapshots, missing SIMD, isolation from 6.4, focus and layout.

Before the final question guard, Compact also passed the extended 48-generation suite on desktop and at 390 px, including comparisons, replay, cancellation and the long camera story. That earlier run stopped during its 320 px pass when the guard changed. The final checks above use fresh archived builds and only the three new starter sequences.

Illustrative desktop timings from the final runs appear below. Each edition ran one browser session at a time, with different editions and other local work running concurrently. These observations include CPU contention. A fresh single-job run is preferable for speed comparisons.

| Edition | Cold start | Median first token | Median / p95 turn | Median reply tokens/s including prefill |
|---|---:|---:|---:|---:|
| Compact | 1.70 s | 0.99 s | 1.23 / 1.77 s | 9.33 |
| Q4 | 2.01 s | 1.66 s | 2.37 / 3.39 s | 4.43 |
| Ternary | 2.03 s | 1.63 s | 2.19 / 3.30 s | 4.67 |

## Repeat from the website repository

Run `npm run build` then `npm start -- 4205`. Leave the preview open and run the following in a second PowerShell session with Python Playwright and Chrome installed. Use fresh output directories. Omit `--session guided` for the extended matrix.

```powershell
foreach ($model in 'compact','large','ternary') {
  python -B -u tools/six-five-check.py --port 4205 --edition $model --session guided --output "checks/65/player/$model"
}
python -B -u tools/six-five-check.py --port 4205 --session switch --output checks/65/player/switch
python -B -u tools/catalogue-check.py http://127.0.0.1:4205
python -B -u tools/nav-check.py http://127.0.0.1:4205
```
