# Recall 7.0 in SoftN

[Open the local demo](http://127.0.0.1:4211/softn/#recall-seven) · [Download the app](http://127.0.0.1:4211/downloads/recall-seven.softn) · [Try Recall 6.9](http://127.0.0.1:4211/softn/#recall-six-nine)

Start with **D Combined**. Type freely or choose a suggested chat. Each suggestion loads one editable message. **Leave example** keeps your draft and stops the prompts. **New chat** clears the conversation but leaves approved facts in memory.

**What to watch for** — Recall can find the right detail and still give poor advice. Check which message it picked, what the writer made of it and whether the final reply helps. Use fictional examples. Treat advice as experimental.

## Back to the bread

Try eight messages in the same chat. Keep the suggested text for one run, then change the baking problem and try again.

1. Hey, got a minute?
2. I’m learning to bake bread.
3. The dough stuck to my hands.
4. Can you give me one tip?
5. By the way, I went for a walk yesterday.
6. There were pelicans on the river.
7. Back to the bread. What could I try?
8. Thanks for chatting. See you later!

After each request for advice, choose **Compare earlier detail on and off**. Look for something you could actually do about sticky dough. A tip about walking, a repeated sentence or generic encouragement can sound natural and still miss the point.

Open **Inspect** to see the exact earlier message, its position in the chat and what reached the writer. In this example, both runs include “The dough stuck to my hands.” in the recent messages. Turning the reminder on repeats it just before the question. In a longer chat the reminder may be the only place the writer can see it. Both runs start from the same chat and leave it unchanged. Switching the feature off restores the earlier reader and checker. That can also change the action, such as interpreting the request as a factual question instead of a request for advice. The comparison flags this change.

Here is what happened with the messages above in a fresh workspace.

| Edition | First tip | Back to bread |
|---|---|---|
| 6.9 | “For your hands, try one small part at a time.” | The draft suggested a shorter walk. The checker said the request was unsupported. |
| 7.0 | “For a start, make a small batch first.” | The reader found message 3. The writer still said “You could try a shorter steep.” |

Neither edition addressed sticky dough. In 7.0, the last tip had the same writer draft with the reminder on and off. Turning it off changed the action from **Offer one idea** to **Answer** and the checker declined the request.

## Blurry photos

Start a new chat and send these messages one at a time.

1. I’ve been learning photography.
2. My photos come out blurry when the light fades.
3. What should I try first?

With the reminder on, the writer repeated “the light fades away” twice in one sentence. An early 7.0 build displayed the repetition. The updated checker replaces the draft with “Try taking a photo of the same scene from two different heights.” It gives the same final answer with the reminder off, despite a different draft. This removes the repetition but still misses the low-light blur. Try changing the problem and comparing again.

The app distinguishes the **writer draft** from the **final reply**. Open **Show earlier writer draft** to inspect a previous correction. A rare word in the final answer may come from the checker. The number of distinct drafts measures exact repetition, so a high count alone says little about relevance.

## Where is Élodie?

Introduce the friendship, ask where Mia’s friend lives, then add the city and ask again. The first question lacks an answer. A question about Élodie’s city can use the name from your message without claiming a location.

After “Élodie lives in Gdańsk.”, choose **Compare direct copy on and off**. Both runs use the same generated tokens. The copy step inserts exact source text after the ordinary checker accepts the evidence. That checker is still available when direct copy is off. Inspect highlights each name and place in the original text.

The writer spelled the city “Gdařsk” in both runs. Both final replies said “Gdańsk”. This example shows why a correct answer alone cannot tell you whether the writer got the name right.

## Try approved memory

Choose **Correct a city**. Use **Review facts** to approve Adelaide, then approve the correction to Wellington. Choose **New chat and ask** and **Compare all 4**. Only B Memory and D Combined can read approved facts. A Transformer reads recent text. C Graph searches the current chat.

In a fresh chat, B and D returned Wellington. C said it lacked the city. A made an unrelated statement about the laws of physics. Check the evidence before trusting a fluent answer.

The chat reminder is temporary. Cross-chat memory requires approval. Changing editions opens a separate workspace, and **Local snapshot** lets you deliberately transfer facts. Use fictional details. Anyone with a snapshot can read the exported facts. Clearing the app leaves exported copies intact.

## How it runs

The SoftN app includes one 249,073,920-parameter writer, a 15,171-parameter reader, a 41,216-parameter action classifier from 6.9, a tokenizer and the [ZIPP WebAssembly decoder](../v66/KERNEL.md). The ternary linear weights use a learned scale per group. The embeddings use signed eight-bit values. There is no remote inference service.

The reader considers up to 64 earlier user messages. The writer receives up to 12 recent exchanges plus a question and any cues within 160 input tokens. Replies stop at 96 tokens. **Compare response choice on and off** is still available when the action model supplies a cue. This comparison changes how the app selects a response type. The earlier-detail comparison changes the reminder.

## Browser measurements

The app is 56,478,145 bytes packaged and 63,547,870 bytes unpacked. Both fit the 64 MiB limit. It requests no SoftN permissions. The decoder allocates 100,335,616 bytes of WebAssembly memory. Chrome and the player use additional memory.

Desktop runs used Chrome 159.0.8154.113 on Windows with the same 19 prompts and modes. The timings exclude ten additional comparison generations in 7.0. Other CPU workloads were running during the 7.0 test. These single runs describe the two sessions and cannot establish a speed difference between models.

| Edition | Startup | Median first token | Median turn | 95th percentile turn | Median tokens/s |
|---|---:|---:|---:|---:|---:|
| 6.9 | 2.23 s | 475 ms | 889 ms | 1.96 s | 14.0 |
| 7.0 | 1.92 s | 618 ms | 1,171 ms | 3.43 s | 8.7 |

An independent Node run reproduced all 19 desktop drafts for 6.9 and all 29 for 7.0 with the packaged WebAssembly decoder. Replaying 7.0 through the reader and checker also matched all 29 displayed replies and verification states. The checker update left all 29 prompts and drafts unchanged. It changed two displayed replies, both for the photography question in the example and its replay. These checks measure reproducibility. They give the same credit to a repeatable mistake as to a useful answer.

Four offline sessions produced the same prompts, tokens, drafts, displayed replies and highlighted source text across 116 generations. The tests used Chrome windows 1,366, 390 and 320 pixels wide, plus a separate import of the downloaded app at 320 pixels. The narrow layouts ran on the same computer. A cancelled generation left memory unchanged. Simulated failures covered missing SIMD support, unavailable storage, rollback after a refused write and detection of a damaged record.

The build adds one app. All 56 earlier SoftN downloads retained their original SHA-256 hashes. In the 320-pixel browser test, switching between 6.9 and 7.0 kept their workspaces separate. An approved snapshot transferred facts successfully in each direction. Navigation, search and pagination checks covered all 57 apps and 40 studies on desktop and touch layouts.

## Reproduce

With both model exports installed, run `npm run build` and `npm start -- 4211` from the website repository. Open a second terminal with Python Playwright and Chrome installed. Use new output folders for each run.

```powershell
npm run test:recall-seven
python -B -u tools/seven-check.py --control --output checks/70/control
python -B -u tools/seven-check.py --output checks/70/browser
python -B -u tools/catalogue-check.py http://127.0.0.1:4211
python -B -u tools/nav-check.py http://127.0.0.1:4211
```
