# Recall 6.7 in SoftN

[Try the local player](http://127.0.0.1:4208/softn/#recall-six-seven) · [Download the app](http://127.0.0.1:4208/downloads/recall-six-seven.softn) · [Try 6.6](http://127.0.0.1:4208/softn/#recall-six-six)

Start in **D Combined**. Write your own message or click one of the three examples. Edit any line before you send it. The suggestion after each reply loads the next line. Choose **Leave example** to keep your draft and stop the suggestions. **New chat** clears the conversation and keeps approved facts.

## Try a change of subject

Choose **Change the subject**. Say hello, ask the writer just to listen and then interrupt with a request to talk about photography. End by asking for a question about your favourite photo. Look for a response with one relevant question.

The local writer opened with “Hey there! What have you been up to?” It respected the listening request and switched to photography. For the final request it asked “What do you like most about photography?” The checker made the question more specific and showed “What stands out to you about your favourite photo?”

Open **Inspect** to see the chosen action and what the writer read. A reply that differs from the writer’s original words has separate draft and final labels. Help from the checker counts toward the final response only.

## Change a city in memory

Start a new chat and choose **Correct a city**. Send Adelaide, correct it to Wellington and ask where you live. Inspect the highlighted source. The correction came from a recent message. Nothing has been saved.

Restart the example. This time choose **Review facts** before sending, approve Adelaide and then review and approve the correction to Wellington. Select **New chat and ask**, followed by **Compare all 4**. The question now has no earlier chat to draw on.

| Mode | Access | Observed answer |
|---|---|---|
| A · Transformer | Recent text | “You live in a city.” |
| B · Memory | Approved cells | “You live in Wellington.” |
| C · Graph | Current chat | “I don’t know. You haven’t told me your city yet.” |
| D · Combined | Current chat and approved cells | “You live in Wellington.” |

In the unsaved chat, 6.7 drafted “Thanks for telling me.” and “Thanks for clearing that up.” Both passed unchanged. The 6.6 writer said goodbye on both statements and the checker corrected them. In the new chat, the checker in C replaced “You live in a city.” with an explicit acknowledgement that the current chat had no city.

The player uses the local SoftN workspace. Only approved facts persist. Use fictional details. The 6.6 and 6.7 apps have independent storage. You can deliberately copy approved facts between them using a `recall-six-five/1` snapshot. Anyone with a copy of an exported snapshot can read the approved facts. Clearing the app leaves exported copies intact.

## Follow four clues

Start a new chat and choose **Follow four clues**. Introduce Márta, Julianne, Béatrice and Sebastián. Give Sebastián a city. The next line interrupts with a story about old photographs, pushing all four clues outside the writer’s recent text. The question asks where Márta’s friend’s friend’s friend lives.

The graph reader can still see the clues. It traces **Márta → Julianne → Béatrice → Sebastián → Invercargill**. The four statements cost 62 tokens, more than the 48 reserved for evidence. Once the reader has verified each link, it can pass the last fact to the writer in 18 tokens. Inspect shows the complete path, the short hint and the exact writer input.

Choose **Compare with and without the hint** under that answer. The player generates two drafts using the same writer, earlier replies, question and approved memory. Only the hint in the writer input changes. The checker can see all four clues in either case. This comparison leaves your chat and memory unchanged.

| Run | Writer draft | Final reply |
|---|---|---|
| 6.6 | “I don’t know why.” | “Sebastián lives in Invercargill.” |
| 6.7 with hint | “I don’t know why.” | “Sebastián lives in Invercargill.” |
| 6.7 without hint | “I don’t know why.” | “Sebastián lives in Invercargill.” |

**The short hint did not fix this draft.** The writer also repeated “Thanks for sharing.” on four consecutive facts. The checked city answer alone does not establish that the writer followed the path. The reader supplied the end of the path. The 6.6 run also changes the writer weights, so use the two 6.7 rows to isolate the effect of the hint. These examples illustrate behaviour. See the [graph benchmark](EVIDENCE.md) and [conversation benchmark](BENCHMARK.md) for measured results.

### Try a case where the hint helps

Choose **New chat**, then **Follow four clues** in D. This time edit just lines 3 and 4 to use Mia and Darwin. Send each line separately and keep the photograph interruption. The final question uses curly apostrophes, as in the suggested message.

1. Márta is friends with Julianne.
2. Julianne is friends with Béatrice.
3. Béatrice is friends with Mia.
4. Mia lives in Darwin.
5. Quick change of subject. Yesterday I found a box of old photographs in a drawer. Most were taken on a camping trip years ago. I spent the afternoon sorting them into little piles and writing the dates on the back.
6. Where does Márta’s friend’s friend’s friend live?

Select **Compare with and without the hint**. The reader reduced 50 evidence tokens to 10. With the hint the writer said “Mia lives in Darwin.” Without it the draft was “I don’t know why.” Both checked replies named Darwin. The hint itself names Mia and Darwin, so this demonstrates using supplied evidence. The graph reader did the reasoning.

This example was chosen after testing several names and cities. It worked in independent Node and browser runs and is excluded from all benchmark totals.

## Inside the app

One 249,073,920-parameter writer and a 15,171-parameter reader run locally. The shared ZIPP WebAssembly SIMD decoder reads packed ternary linear weights with one scale per 128 weights and int8 embeddings. The reader can search up to 64 earlier messages. The writer receives at most 160 input tokens and can generate up to 96 reply tokens.

| Item | Value |
|---|---|
| App ID | `com.neuralautomata.recall-six-seven` |
| Archive / expanded bytes | 56,665,475 / 63,220,788 |
| Writer bytes | 62,546,944 |
| WASM linear memory | 100,335,616 bytes, excluding browser and player overhead |
| Archive SHA-256 | `9017d7c04e5ea9470b579888e9a679fb0c41e5702e13f4c72bfed86ef9ccc2f8` |
| Writer SHA-256 | `0835edce6fbb1dec743660e3883ba4dd47239b9cfdce5b1e4aa017e914f89dcd` |
| Decoder SHA-256 | `0318610ec9220d995face16ab7de18bd3c8fdb4d33d91399fc2f8cf5e8858097` |

Both archive sizes fit under 64 MiB. The app requests no permissions. After loading, the tests blocked the network for each session. The same ZIPP and SoftN path handles the downloaded archive and the embedded app.

## Where the checker still struggles

We tested “Actually, ask me something about archery, no tips.” with a fixed earlier exchange. The writer drafted “What do you like most about archery?” The old check replaced it with a listening response. A display rule added after the study now keeps that question. With fresh generated replies to the same earlier user messages, the writer itself answered “I’m listening.” The display rule left it unchanged. The rule can preserve a useful question only when the writer supplies one.

## Browser checks

Chrome 159.0.8154.113 on Windows ran 19 generations in each of four sessions. Desktop used a 1366 px viewport. The other sessions used 390 and 320 px viewports, with one additional 320 px import of the downloaded app. The same inputs produced matching tokens and replies across all 76 generations. Independent Node replay matched every desktop token sequence for both 6.7 and the original 6.6 control.

The browser test compared the same turn twice, checked that only the 18-token hint changed in the writer input and confirmed that all four supporting statements stayed visible in both runs. The comparison preserved the chat length and made no storage writes. The test also checked editing, keyboard focus, cancellation, the 160-token input limit, correction review and reload, storage failure, rollback, corrupted memory and unavailable SIMD. Switching between 6.6 and 6.7 preserved independent workspaces. A separate check transferred a snapshot manually in each direction.

| Desktop | Startup | Median first token | Median / p95 turn | Median reply tokens/s |
|---|---:|---:|---:|---:|
| 6.6 | 1.22 s | 260 ms | 404 / 884 ms | 22.91 |
| 6.7 | 1.13 s | 205 ms | 380 / 1,123 ms | 26.20 |

The timings use the same 17 messages and modes in both editions, excluding the two extra 6.7 hint trials. Startup includes the local download. Throughput includes prompt processing. The replies and lengths can differ. Concurrent work on this machine varied, so these single runs cannot establish a speedup.

## Reproduce

From the website repository with both model exports installed, run `npm run build` and `npm start -- 4208`. Use a second terminal with Python Playwright and Chrome installed and choose new output directories.

```powershell
python -B -u tools/six-seven-check.py --control --output checks/67/control
python -B -u tools/six-seven-check.py --output checks/67/browser
python -B -u tools/catalogue-check.py http://127.0.0.1:4208
python -B -u tools/nav-check.py http://127.0.0.1:4208
```
