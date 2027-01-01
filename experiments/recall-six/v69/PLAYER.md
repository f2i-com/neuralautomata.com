# Recall 6.9 in SoftN

[Open the local player](http://127.0.0.1:4210/softn/#recall-six-nine) · [Download the app](http://127.0.0.1:4210/downloads/recall-six-nine.softn) · [Try 6.8](http://127.0.0.1:4210/softn/#recall-six-eight)

Select **D Combined**. Write your own message or choose an example. You can edit each suggestion before sending. **Leave example** keeps the draft. Start each experiment with **New chat** to keep earlier messages from influencing it.

The app runs a 249,073,920-parameter writer, a 15,171-parameter reader and a 41,216-parameter model that chooses how to respond. The writer uses ternary linear weights with a learned scale for each group and signed eight-bit embeddings. The [ZIPP decoder](../v66/KERNEL.md) reads the packed weights inside the SoftN app.

**Inspect** shows the input, action, generated tokens and evidence. If a checker replaces the draft, both texts stay visible. After another turn you can expand **Show earlier writer draft**. A correct final reply can still conceal a mistake in the writer.

## Share some news

Send the greeting, celebrate a first painting, describe the scene and say goodbye. Look for a specific response to the scene. The count above the conversation measures how many drafts are different word for word. It cannot tell you how good they are.

On the suggested painting example, the writer asked “What did you paint?” When the user mentioned a beach at sunset it asked “What do you enjoy about it?” That could fit many stories. The greeting and goodbye worked, but there was little evidence of understanding the scene.

## Listen or help?

Try these messages in one conversation. Choose **Compare response choice on and off** after each reply. The two runs use the same writer, chat history, approved facts and question. The comparison leaves the chat and facts unchanged.

1. Just listen for a minute. I had a tough day.
2. I’m getting into pottery. Could you give me one tip?
3. Can you ask me something about my garden?

Look for an acknowledgement without another question, a single useful suggestion, then one question about the garden. Open **Inspect** to see the action model’s choice and cue. Its score measures how strongly it favours a label. It can be confident and still wrong. Low confidence or an explicit conflicting instruction can block its suggestion.

The earlier reader also has action cues. Disabling response choice leaves that reader in place. If both versions send the same cue, check the input IDs before crediting the new classifier.

### What happened in the player

| Request | Choice enabled | Choice disabled |
|---|---|---|
| Listen | Same listening cue | Same listening cue |
| A pottery tip | “For pottery, try one small part at a time.” | “For pottery, try this: try one small part at a time.” |
| Ask about the garden | Same question cue | Same question cue |

On the first turn, the writer still asked “What went wrong with the day?” The checker replaced the draft with “That sounds hard. I’m listening.” On the second turn, changing the cue from [advise] to [suggest] removed some repetition. Both tips were generic. The 6.8 writer asked “Sure. How’s pottery going?” instead of offering advice.

The last turn reveals a point-of-view error. The writer asked “What got you interested in my garden?” A display rule added after the study changes **my** to **your** on this direct request. Both settings show the original draft beside the correction. These examples illustrate individual responses. See the [conversation study](BENCHMARK.md) for the broader results.

## Keep the accents

Send “Mia is friends with Élodie.” Then ask “Where does Mia’s friend live?” The app has a name but lacks a city. It can copy the name into a question. That question does not verify or save a location.

Send “Élodie lives in Zürich.” and repeat the question. Open **Inspect** to see the exact characters highlighted in their original messages. Try changing the city to Gdańsk or replacing the name in both messages.

**Compare direct copy on and off** keeps the same writer input and draft. When direct copy is enabled, the app inserts the exact source text into a sentence or a question only after the ordinary checker accepts the evidence. The ordinary checker still runs when direct copy is disabled. Different routes can produce identical replies.

In this run the writer independently spelled Élodie and Zürich correctly. Both versions asked “Where does Élodie live?” and later answered “Élodie lives in Zürich.” With copying enabled, **Inspect** shows where each copied word came from. The original 6.8 writer also got this example right.

Try the same conversation again with “Élodie lives in Gdańsk.” The browser run produced “Élodie lives in Gdaźsk.” in the draft. The displayed reply correctly preserved **Gdańsk**. That demonstrates an error in the writer and a correct final spelling. The ordinary checker can also repair a misspelled city. See the [spelling study](SPANS.md) for controlled comparisons.

## Test approved memory

Select **Correct a city**. Choose **Review facts** and approve Adelaide. Review and approve the correction to Wellington. Choose **New chat and ask**, then **Compare all 4**. Only B Memory and D Combined have access to the approved city. A Transformer reads recent text and C Graph can follow links in the current chat.

Each app edition stores approved facts separately. Use fictional details. Approved facts can be copied between editions with **Local snapshot**. Exported snapshots are readable by anyone who has the file. Clearing a workspace leaves exported copies intact.

## Package and browser measurements

The download is 56,737,269 bytes. The expanded app occupies 63,534,022 bytes, including the 62,546,944-byte packed writer. The decoder uses 100,335,616 bytes of WebAssembly memory. The browser and SoftN need more memory at runtime. The app requests no permissions.

| Desktop | Startup | Median first token | Median / p95 turn | Median reply tokens/s |
|---|---:|---:|---:|---:|
| 6.8 | 1.24 s | 294 ms | 524 / 973 ms | 23.58 |
| 6.9 | 1.29 s | 296 ms | 609 / 1,023 ms | 18.87 |

The two desktop runs used the same 15 messages and modes. Each edition generated its own conversation history. The table excludes the 10 extra comparison drafts in 6.9. Startup includes the local download. Throughput includes prompt processing. The 6.9 run was slower on this machine, but background work and response lengths varied. These single runs cannot isolate the classifier’s cost.

Chrome 159.0.8154.113 on Windows ran 25 generations at each of three viewport widths (1,366, 390 and 320 pixels) and in a separate 320-pixel import of the SoftN archive. The tests blocked the network after loading. The 100 runs matched across sessions for each prompt, generated token sequence, displayed reply and highlighted source. Node replay matched all 25 desktop drafts and the 15 control drafts. The reviewed display module also reproduced all 25 desktop inputs, verification states and final replies.

Tests covered editing, keyboard navigation, cancellation, input limits, corrections, reload, failed saves, rollback, corrupt snapshots, unavailable SIMD and isolation between editions. An additional check transferred approved facts by manual snapshot in each direction. All 55 earlier SoftN archives remained byte-identical. Catalogue and navigation checks covered 56 apps and 40 studies.

## Reproduce

Install both model exports and run `npm run build` followed by `npm start -- 4210` from the website repository. With Python Playwright and Chrome installed, use new output directories in a second terminal.

```powershell
node experiments/recall-six/v69/test.mjs
python -B -u tools/six-nine-check.py --control --output checks/69/control
python -B -u tools/six-nine-check.py --output checks/69/browser
python -B -u tools/catalogue-check.py http://127.0.0.1:4210
python -B -u tools/nav-check.py http://127.0.0.1:4210
```
