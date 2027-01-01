# Recall 6.8 in SoftN

[Open the local demo](http://127.0.0.1:4209/softn/#recall-six-eight) · [Download the SoftN app](http://127.0.0.1:4209/downloads/recall-six-eight.softn) · [Compare 6.7](http://127.0.0.1:4209/softn/#recall-six-seven)

Choose **D Combined** and try an example. Each suggestion puts one message in the editor. You can change the words before sending. **Leave example** keeps your draft. **New chat** clears the conversation and keeps only approved facts.

**Inspect** shows the actual writer input and the supporting messages. When the checker edits a reply, the app shows both versions. After you move on, **Show earlier writer draft** reveals what changed. A successful checked answer can come from the reader or a display rule. The writer can still make mistakes.

## Try the same question with and without topic lookup

Choose **Revisit a hobby**. Start with sailing, mention pottery, then select **Interrupt with a short story**. Send the story and ask “What was the first hobby I mentioned?” Choose **Compare topic lookup on and off**. The two runs use the same writer and chat. Turning lookup off changes both the hint and how the answer is checked. Neither run adds a message or saves a fact.

| First question | Writer draft | Final reply |
|---|---|---|
| Lookup on | You mentioned sailing. | You mentioned sailing. |
| Lookup off | We started with pottery. | I don’t know. That request is outside the supported facts. |

Inspect the two inputs. The writer’s recent conversation starts at pottery and the original sailing message has dropped out. With lookup on, the reader finds the first activity in the longer chat and supplies “You mentioned sailing.” The writer copies that clue. This example tests access to a source in the chat. It does not show that the writer learned a fact in its weights.

Next send “Ask me about the first hobby I mentioned.” Repeat the comparison.

| Follow-up | Writer draft | Final reply |
|---|---|---|
| Lookup on | You mentioned sailing. | What got you interested in sailing? |
| Lookup off | What do you enjoy about sailing? | What do you enjoy about sailing? |

This time both inputs already contain the earlier answer about sailing. With lookup on, the writer repeated a statement and needed the checker to turn it into a question. The unassisted draft was more useful on this turn. In a separate run of the original 6.7 app, the first question went unanswered and the next question was about the train.

## Check the names

Choose **Which Mira?** and send the suggested messages in order. Try changing the names or city and repeat the experiment. In the original example, Mira Stone is friends with Tomás and Mira Hart is friends with Nora.

1. “Where does Mira’s friend live?” The writer invented “Nora lives in the sun.” The checker asked “Do you mean Mira Stone or Mira Hart?”
2. “Where does Mira Stone’s friend live?” The reader knew the friend but lacked his city. The writer and checker both asked “Where does Tomás live?” This clarification is marked unverified.
3. Send “Tomás lives in Zürich.” Repeat the full question. Check that both names retain their accents in “Tomás lives in Zürich.” Inspect highlights the two supporting statements.

## Try a casual chat

Choose **Chat about baking**. The greeting “Hey! How’s it going?” produced “Hey! I’m here and ready to chat. How are you?” In 6.7 the writer gave a greeting but the checker replaced it with a farewell. A narrow greeting rule in 6.8 prevents that particular error.

The five messages produced five distinct drafts. Read the replies as well as the count. “What’s the breadcrumber?” after a new bread recipe is a clear mistake. The counter measures exact repetitions, so even a nonsensical reply can increase it. Across a larger set of prompts, replies still repeated frequently. See the [conversation benchmark](BENCHMARK.md) and [topic study](TOPICS.md).

In **Change tastes**, start with jazz and switch to folk music. Ask “What did I like before?” and “What do I like now?” Compare the highlighted statements. This example draws on the current chat. The reviewed version also keeps “What interests you about folk music?” where the earlier checker substituted a goodbye.

You can also withdraw a preference. Start a fresh chat and send “I like jazz.”, then “I dislike jazz.” and finally “What do I like?” The writer still drafted “You like jazz.” The reviewed checker withheld that claim and asked “I don’t have a clear preference to use. What would you like to talk about?”

## Try approved memory

Choose **Correct a city**. Select **Review facts** and approve Adelaide, then review and approve the correction to Wellington. Choose **New chat and ask** followed by **Compare all 4**. Only B Memory and D Combined have access to approved facts. In this run they answered Wellington. A Transformer said “You live in a city.” C Graph explained that the current chat lacked a city.

Only approved facts persist across chats. Each app edition has its own workspace. Use fictional details. You can copy approved facts between 6.7 and 6.8 with **Local snapshot**. Anyone with a copy can read it. Clearing the workspace leaves exported copies intact.

## What runs on the device

The SoftN package includes a 249,073,920-parameter writer, a 15,171-parameter reader, a tokenizer and the [ZIPP WebAssembly SIMD decoder](../v66/KERNEL.md). The writer packs three-valued linear weights with a scale per group. The embeddings use signed eight-bit values. The app reads up to 64 earlier user messages. The writer receives at most 12 recent exchanges plus the question and any hints, all within 160 tokens. Generation stops at 96 tokens.

| Component | Bytes |
|---|---:|
| Packed writer | 62,546,944 |
| SoftN download | 56,647,299 |
| Expanded package | 63,239,993 |

The expanded package fits under 64 MiB. The decoder uses 100,335,616 bytes of WebAssembly memory at runtime, including the packed writer. The browser and SoftN require additional memory. The app requests no network permissions.

## Browser measurements

Chrome 159.0.8154.113 on Windows ran 27 generations in each of four offline sessions. The embedded app ran at viewport widths of 1,366, 390 and 320 pixels. The fourth session imported the downloaded SoftN app at 320 pixels. Across all 108 generations, each case produced identical inputs, tokens, drafts, checked replies and highlighted sources across sessions. Independent Node replay matched all 27 desktop drafts and the original 23 control drafts.

The browser tests also exercised keyboard controls, editing and cancellation, input limits, correction review, reload, unavailable SIMD, temporary memory, failed saves, rollback, corrupt snapshots and edition switching. A separate test copied approved facts by manual snapshot in both directions. Switching editions alone transferred no facts. All 54 earlier SoftN files matched the previous build byte for byte.

| Desktop | Startup | Median first token | Median / p95 turn | Median reply tokens/s |
|---|---:|---:|---:|---:|
| 6.7 | 1.44 s | 350 ms | 728 / 1,589 ms | 13.51 |
| 6.8 | 1.41 s | 380 ms | 681 / 1,332 ms | 14.57 |

These single runs used the same 23 prompts and modes in each edition. The four extra 6.8 comparison runs are excluded. Each writer supplied its own earlier replies. Startup includes the local download. Throughput includes prompt processing. Output lengths and concurrent machine load varied, so the timings cannot establish a speedup.

## Reproduce

Install both model exports in the website repository. Run `npm run build` and `npm start -- 4209`. In a second terminal with Python Playwright and Chrome available, use new output directories.

```powershell
python -B -u tools/six-eight-check.py --control --output checks/68/control
python -B -u tools/six-eight-check.py --output checks/68/browser
python -B -u tools/catalogue-check.py http://127.0.0.1:4209
python -B -u tools/nav-check.py http://127.0.0.1:4209
```
