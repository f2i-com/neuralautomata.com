# Recall 6.2 in SoftN

[Open the chat](https://neuralautomata.com/softn/#recall-six-two) or [download the SoftN app](https://neuralautomata.com/downloads/recall-six-two.softn). The app bundles the 49,750,400-parameter writer, tokenizer, ZIPP WebAssembly SIMD decoder and memory code. Once loaded, the model runs on your device. It can make mistakes. Try fictional details.

## Try switching people

Start with **D Combined**, the default. Choose **My name is Mia**. The editable draft says “My name is Mia. I live in Perth. I like painting.”

1. Choose **Send**, then **What’s my name?** and send the question. Recall can use the message in this chat. Choose **New chat** to remove that context.
2. Choose **My name is Mia** again. This time, select **Review facts**. Read the three source sentences and uncheck anything you want to leave out. With all three selected, choose **Approve selected**. Saving starts a new chat. Ask “What do I like?” and check whether the answer mentions painting.
3. Choose **New chat**, then **Nora and Owen**. Send the draft followed by the two suggested questions, one at a time. Nora lives in Cairns and Owen lives in Darwin. Ask “And me?” The city for the speaker is Perth. Open **Inspect** to see the evidence behind each answer.
4. Enter “Actually, I live in Hobart.” Choose **Review facts** and check the proposed replacement before approving. Reload and ask “Where do I live?” The approved answer should now be Hobart.
5. Use **Forget** to remove one detail or **Clear workspace** to remove everything in this app. Neither action erases a separately exported copy.

To chat without saving anything, try **hey**, **I went for a walk** or **Switch topics**. Enter sends a message and Shift + Enter inserts a line break. A starter only fills the draft. To review a message you just sent, leave the composer blank and choose **Review last message**. Ordinary messages never approve a fact or update the writer’s weights.

## Read the result

| Mode | Sources |
| --- | --- |
| A · Transformer | Recent text |
| B · Memory | Recent text and direct reads of approved facts |
| C · Graph | Relationships in the visible conversation |
| D · Combined | Relationships in the conversation and approved facts |

Each mode keeps its own chat. **New chat** clears all modes and retains approved memory. **Compare all 4** takes the same earlier user messages, replaces previous replies with “Okay.” and runs all modes without appending turns. Try **Follow a friend** under Memory, approve both steps, then choose **New chat with question** and **Compare all 4**. On narrow screens, scroll inside the replies to reach all four cards. Only D has access to both the saved friend link and the full route through it.

**Generated** means the model wrote the displayed text. **Generated · checked** means its draft passed a check against the retrieved evidence. When the checker changes an answer, expand **Inspect** to compare the original draft and the displayed response. It also shows the exact prompt, input and output token IDs, omitted turns, lookup paths, cell revisions and timings. The evidence comes from user messages or approved facts. A checked answer can still be wrong if the source was wrong. Casual chat has no factual check.

Memory is limited to 64 facts, and each writer call can use up to 160 input and 96 reply tokens. The parser supports selected English phrasing. An ambiguous question can require clarification. Use **Local snapshot** to copy or restore approved memory. Inspect the proposed contents before replacing the workspace. A failed save retains the earlier version. If storage is unavailable, the player marks memory temporary. The web app uses `com.neuralautomata.recall-six-two` as its own storage identity, separate from earlier releases. A file import uses the runtime’s archive-based identity.

## Build and test

Use Node 22.12 or newer, Python Playwright and Chrome. Keep the original Recall Chat assets and the paired `recall.bin` and `writer.json` exports in each installed writer directory. A missing pair omits that version. A partial or inconsistent export stops the build. From the repository root run

```powershell
npm ci
npm run build
npm start -- 4198
```

In a second terminal run

```powershell
python -B tools/six-two-check.py --base http://127.0.0.1:4198 --output checks/recall-six-two/player
python -B tools/catalogue-check.py http://127.0.0.1:4198
python -B tools/nav-check.py http://127.0.0.1:4198
```

The browser check loads the actual published-format SoftN archive into the site’s engine-2 runtime. It blocks networking after each load, restoring local access only for explicit reloads. A separate session imports the same bytes through the SoftN mount API. Mobile checks use narrow Chrome viewports with touch emulation on the desktop computer. Physical phones and a standalone desktop player require independent testing.

| Asset | Bytes | SHA-256 |
| --- | ---: | --- |
| Recall 6.2 SoftN archive | 46,069,408 | `f67db46bd10b25acae7ed0490edbff83c15c8f6a0d3288f1a534a251e0f71384` |
| Packed writer | 50,050,848 | `7ddd27a2b6a72ffa2f205cf02668ec0d9526b04140321496f30175ed5ecb4345` |

## Local verification

In a separate storage check, unchecking Perth before approval saved only Mia and painting. Two suggested questions remained and the city was absent from memory after a reload. Saving a separate record in 6.1, opening 6 and clearing 6.2 in the same browser left that 6.1 record intact. The 6, 6.1 and original Recall Chat archives retained their previous byte hashes.

Both the home and research pages linked to the same verified archive bytes. The 47-app catalogue passed search and pagination checks on 320 and 1366 pixel viewports. The browser suite also simulated SIMD rejection, temporary storage, a failed write and a corrupted snapshot. A failed correction preserved the earlier fact. The 18 desktop conversation and profile drafts matched an independent run of the packed writer in Node WebAssembly token for token.

All four sessions passed in Chrome 159.0.8154.113 with the SoftN lite runtime. The web preview ran at widths of 1366, 390 and 320 pixels. The raw file import ran at 390 pixels. Each session produced identical token IDs and text on the same 15 turns and four comparison answers, with no network requests while offline. In all eight scripted profile and city questions the writer’s draft matched the checked reply. These are demonstrations of specific inputs. They do not measure performance on unseen conversations.

| Message | Observed writer reply |
| --- | --- |
| hey | Hey there! How’s your day going? |
| Can we talk about music instead? | Sure! What interests you about music? |
| My name is Mia. I live in Perth. I like painting. | What do you like about painting? |
| Where does Nora live? | Nora lives in Cairns. |
| What about Owen? | Owen lives in Darwin. |
| And me? | You live in Perth. |
| Where do I live? (after approving the change and reloading) | You live in Hobart. |

After the friend correction and reset, D generated “Leo lives in Hobart.” A, B and C lacked the full evidence path and all three generated an irrelevant self-introduction. C separately flagged the missing friendship link.

The release check used `--jobs 5` alongside other benchmarks. Under this load the median complete turn across 16 comparison answers was 3.05 seconds, with a 95th percentile of 4.14 seconds. One cold load per session took 2.71 to 3.25 seconds. The decoder allocates 214,499,328 bytes of WebAssembly memory. For single-session timing, run the commands above without concurrent jobs.
