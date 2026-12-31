# Recall 6.3 in ZIPP and SoftN

[Open the chat](https://neuralautomata.com/softn/#recall-six-three) · [Download the SoftN app](https://neuralautomata.com/downloads/recall-six-three.softn) · [Training](README.md) · [Evaluation](eval/README.md)

The app includes a 49,750,400-parameter writer, tokenizer, ZIPP WebAssembly SIMD decoder and local memory. One download supplies the entire model. The player can answer offline after it finishes loading. Use fictional details and check any answer that matters.

## Three conversations to try

Choose **D Combined**. Each starter fills the message box. Press **Send**, then choose the next suggestion below the conversation. You can edit any message. An edit ends the guided sequence so you can continue in your own words. Choose **New chat** between examples.

| Starter | Try it | What to look for |
| --- | --- | --- |
| **Ask another way** | Send “I’m based in Perth. Nora calls Cairns home.” Ask “Which city is Nora in?” and then “And me?” | Look for Cairns followed by Perth. The second question omits the topic. |
| **Switch topics** | Introduce photography, mention being a beginner and switch to music. Ask “What did we talk about first?” | The first topic was photography. See whether the generated draft got there before the evidence check. |
| **A longer chat** | Follow seven messages from cities to hobbies and back to Nora. | Look for **Message 1 · outside recent text**. Open **Inspect** and compare the omitted exchanges with the evidence included in the writer’s prompt. |

Until you approve something, these details belong to this chat. **New chat** clears all four modes. To remember something across chats, choose **My name is Mia**, **Review facts**, then select only the details you want to keep. **Approve selected** starts a new chat. Try asking “Where do I live?” after approving the city. Review “Actually, I live in Hobart.” to replace that field. You can use **Forget** to remove one fact or **Clear workspace** to erase the app’s saved state. Manage any snapshots you exported separately.

## How to read the results

The writer receives at most 160 input tokens, including the question, evidence and up to 12 recent exchanges. It generates up to 96 reply tokens. The reader in graph modes can search the last 64 earlier user messages for supported details, even when the original statement no longer fits in the prompt. A message number identifies the source of evidence. **Approved memory** indicates a read from a saved cell. Neither implies that the writer learned the fact in its weights.

**Generated** marks an ordinary draft. **Generated · checked** means the draft matched the evidence. **Checked from evidence** means the checker replaced it. A clarification may come from the reader. **Inspect** shows the model’s actual input and draft, skipped exchanges, evidence and timing. The reader recognises a limited set of English expressions. A checked response can still be wrong if it misunderstood a message.

Each mode keeps a separate chat. **A** uses recent text, **B** adds direct access to approved facts, **C** can follow links in the conversation and **D** combines the graph and saved facts. **Compare all 4** gives the modes the same earlier user turns and substitutes “Okay.” for prior replies. It leaves the chat unchanged. **Replay** repeats the previous run.

The web version uses its own storage identity, `com.neuralautomata.recall-six-three`. Imported files use the runtime’s archive-specific identity. Snapshots include approved facts and may contain personal details. Anyone with access to this browser profile or a copied snapshot could read them. The workspace holds up to 64 approved facts.

## Reproduce the checks

Use Node 22.12 or newer, Python Playwright and Chrome. Run the following commands from the website repository root.

```powershell
npm ci
npm run build
npm run test:recall-six-three
npm start -- 4203
```

In another shell, with the preview still running, use

```powershell
python -B tools/six-three-check.py --base http://127.0.0.1:4203 --output checks/63/browser --jobs 5
python -B tools/catalogue-check.py http://127.0.0.1:4203
python -B tools/nav-check.py http://127.0.0.1:4203
```

The browser checks use temporary profiles, block network access after each load and compare displayed text and token IDs. Use one job for timing without competition between test sessions.

## Release checks

The 46,072,648-byte archive has SHA-256 `08d81cc315800adf2386b3a5d2eced4be5fdb17df77e472f88618230a1ebcec4`. It includes one packed writer and one decoder with an empty permission list. The downloadable archives for Recall Chat, 6, 6.1 and 6.2 remained byte-for-byte identical.

Both the home and research pages led to the new player. Search and pagination covered all 48 apps at 320 and 1366 pixels. The navigation checks covered the Pattern lab and SoftN menus, including keyboard navigation and emulated touch. A separate check approved a name and hobby while leaving the proposed city unchecked, reloaded the player and confirmed that only the two selected fields survived. Saving in 6.2 and then clearing 6.3 left the 6.2 data intact.

Fault checks simulated unavailable SIMD, temporary storage, a rejected write and a damaged snapshot. A rejected city correction preserved the earlier record. A damaged snapshot blocked the modes with memory access until the workspace was cleared.

## What the player actually said

The web player ran in Chrome 159.0.8154.113 at viewport widths of 1366, 390 and 320 pixels. A fourth session imported the raw archive at 390 pixels. These were desktop and emulated touch sessions using the SoftN lite runtime. The four runs produced identical text and token IDs across 28 scripted turns and four comparison answers, without network requests after loading. An independent Node WebAssembly run reproduced all 28 desktop drafts token for token.

| User message | Writer’s draft | Display |
| --- | --- | --- |
| hey | Hey! How’s your day going? | Unchanged |
| I’m still learning. | Is there a part of photography you’d like to get better at? | Unchanged |
| Let’s talk about music instead. | Sure! Who have you been listening to lately? | Unchanged |
| What did we talk about first? | We were talking about photography. | Verified |
| Back to Nora, where’s home for her? | You live in Nora. | Nora lives in Cairns. |

The last example shows a retrieval success and a writing error. The source in message 1 fell outside the writer’s recent exchanges. The reader found it, supplied the evidence, and the checker restored the right person and city. A subsequent day question correctly credited message 8. After approving a friend and a move in a separate test, only D generated “Leo lives in Hobart.” The other three modes could not follow the full path and said “I don’t know that yet.”

Across the 16 timed comparison replies, median completion took 1.98 seconds and the 95th percentile was 3.41 seconds. The four initial loads took 3.41 to 4.42 seconds. The decoder allocated 214,499,328 bytes of WebAssembly memory. Parallel checks and benchmarks competed for hardware during this run. These are functional checks of the specific player examples, with separate [evaluation results](eval/README.md) for broader comparisons.
