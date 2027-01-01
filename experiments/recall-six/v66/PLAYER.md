# Recall 6.6 in SoftN

[Try the local player](http://127.0.0.1:4206/softn/#recall-six-six) · [Download the app](http://127.0.0.1:4206/downloads/recall-six-six.softn) · [Compare 6.5 Ternary](http://127.0.0.1:4206/softn/#recall-six-five-ternary) · [Writer benchmark](BENCHMARK.md)

This experimental app contains one local 249,073,920-parameter writer. The shared 6.5 reader has 15,171 parameters. It interprets questions and looks for evidence. The checker can replace a draft, including a premature goodbye in this release. ZIPP runs the WebAssembly SIMD decoder inside the SoftN guest. The writer uses the learned scales from 2,590 training updates. No remote model or API key is required.

## Three short trials

Start in **D Combined**. Pick a starter and choose **Send**. Click the suggested next line to edit or send it. Choose **New chat** between trials. Open **Inspect** to see the action, highlighted evidence, writer input and generated token IDs. A changed draft stays visible beside the checked reply.

| Starter | What to try | What happened here |
|---|---|---|
| Say goodbye | Say hello, share some good news about making pasta and sign off. | The final action was `close`. The writer said “Take care. Talk soon!” |
| Remember a city | Send the city and ask about it in this chat. Then try **New chat**. | The answer was “You live in Cairns.” The fact remained unapproved and unsaved. |
| Follow a friend | Introduce Mira’s friend Leo, correct his city and ask where her friend lives. | The reply “Leo lives in Hobart.” cited the friendship and the corrected city. |

**Listen for an early goodbye.** On “I live in Cairns.” and “Actually, Leo lives in Hobart.” the 6.6 writer said “Thanks for chatting. Bye!” The reader chose `acknowledge` both times, but sent no explicit action cue. The initial 6.6 player accepted both replies. The final player labels them **Writer draft** and shows “Thanks for telling me.” and “Thanks for the correction.” as conversation repairs. The original 6.5 Ternary writer acknowledged both statements without ending the conversation. Both editions retrieved the right city on the next question.

The repair is a narrow display rule added after testing. It applies to supported facts when the reader expects an acknowledgement, the user is not leaving and the unchecked draft says goodbye. It never writes memory or changes the model. An explicit farewell still goes to the writer. Across the 12 scripted generations all raw outputs matched the initial player. Two final replies changed. The next query in each of those chats received the corrected history.

To test persistent memory, select **Remember a city** again. Before sending, choose **Review facts** and approve Cairns. Click **New chat and ask**, then **Compare all 4**. This comparison starts with empty chat history. A is the writer alone, B can read approved facts, C can build a graph from chat and D can use both sources. Only B and D received Cairns. A and C drafted “You live in a city.” The checker in C replaced that with “I don’t know. You haven’t told me your city yet.”

These examples test the controls and give a few concrete replies. Use the [held-out benchmarks](BENCHMARK.md) for accuracy. Use fictional details. The 6.5 and 6.6 apps keep separate local memory. A fact moves between them only if you export and restore a snapshot using the shared `recall-six-five/1` format. Anyone with access to a snapshot can read its facts. Clearing a workspace leaves any exported copies intact.

## What ships

| Item | Value |
|---|---|
| SoftN app ID | `com.neuralautomata.recall-six-six` |
| Writer format | Each inner linear weight takes one of three values. Groups of 128 weights share a scale. Embeddings use int8. |
| Weight bytes | 62,546,944 |
| Download / expanded bytes | 56,683,852 / 63,211,844 |
| WebAssembly linear memory | 100,335,616 bytes |
| Archive SHA-256 | `5a83063180a48b16ca1efb1cfd898427eca473ca3c63955b9f6ae9d7ab2584ee` |
| Writer SHA-256 | `22e3b50e9102d4e8b58751a43c892015244287de66e7167799f15507d430522b` |
| Decoder SHA-256 | `0318610ec9220d995face16ab7de18bd3c8fdb4d33d91399fc2f8cf5e8858097` |

The compressed and expanded package fit within 64 MiB. The WebAssembly memory figure excludes the player, browser, graphics and archive buffers. The decoder processes the prompt in groups of up to 32 tokens and generates one token at a time. The writer receives at most 160 input tokens and can produce up to 96 reply tokens. The graph can search up to 64 earlier messages. The archive requests no permissions.

## Browser checks

Chrome 159.0.8154.113 on Windows generated the same 12 drafts and replies in four sessions of the final player. These used viewports of 1366, 390 and 320 px plus a separate 320 px import of the downloaded archive into the SoftN runtime. Network access was blocked after loading. Independent Node replay matched all 12 desktop token sequences for both 6.6 and the 6.5 Ternary control.

The browser checks covered keyboard focus, narrow screens, input limits, cancellation and review of questions and negated facts. A failed save retained the old value through reload. A damaged snapshot disabled the memory modes. The app also handled unavailable SIMD and temporary storage. Switching between 6.5 Ternary and 6.6 preserved separate workspaces. A separate manual snapshot transfer worked in each direction. The original three-way 6.5 switcher also passed its 320 px isolation check.

| App | Startup | Median first token | Median / p95 turn | Median reply tokens/s |
|---|---:|---:|---:|---:|
| 6.5 Ternary | 1.69 s | 497 ms | 1,101 / 2,962 ms | 8.73 |
| 6.6 before repair | 1.48 s | 211 ms | 560 / 1,045 ms | 15.74 |
| 6.6 final | 1.12 s | 117 ms | 306 / 672 ms | 30.75 |

The desktop runs used the same 12 scripted user inputs and modes, one browser session at a time. First token and throughput include prompt processing. Startup includes the local download and player launch. Each writer’s replies affect its later context and output length. Other work on this PC varied substantially. The two 6.6 runs used the same decoder and weights. Their timing difference illustrates why these single runs cannot establish a speedup. See [the decoder study](KERNEL.md) for controlled measurements with fixed input and output IDs.

## Reproduce

From the website repository with the model files installed, run `npm run build` and `npm start -- 4206`. In a second terminal with Python Playwright and Chrome, use fresh output folders.

```powershell
python -B -u tools/six-six-check.py --control --output checks/66/control
python -B -u tools/six-six-check.py --output checks/66/player
python -B -u tools/catalogue-check.py http://127.0.0.1:4206
python -B -u tools/nav-check.py http://127.0.0.1:4206
```

The control runs the original 6.5 Ternary archive. The initial 6.6 run is a historical measurement, taken before adding the repair to the final app. The 6.6 test records screenshots, prompts, token sequences, evidence, replies and timings. For one check use `--session desktop`, `phone`, `narrow`, `import`, `faults` or `switch`.
