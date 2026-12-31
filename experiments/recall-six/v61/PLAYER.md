# Chat with Recall 6.1 in SoftN

Open [the local demo](http://127.0.0.1:4198/softn/#recall-six-one) or import [the app](https://neuralautomata.com/downloads/recall-six-one.softn) into a compatible SoftN engine-2 player. The app contains the fine-tuned 49,750,400-parameter writer, its tokenizer, font and the original ZIPP WebAssembly SIMD decoder. Once these have loaded, messages and approved facts stay on the device. The model can invent details. Keep examples fictional.

## Try a conversation

Select **hey**, then **Send**. Starters put editable user text into the composer. The writer produces each reply, including greetings. Enter sends a message, Shift + Enter starts a new line, and the composer regains focus after each reply. These are actual replies from the offline test.

| Your message | Generated reply |
| --- | --- |
| hey | Hey there! How’s your day going? |
| I went for a walk today | That sounds nice! Where did you go? |
| along the river | That sounds lovely. What did you see there? |
| thanks heaps | You’re welcome! |

Try **Tell me a joke** followed by “another one”. The writer uses greedy decoding and a short context. Many everyday phrases are similar to its training examples. These examples demonstrate the interface. They do not independently test language generalisation.

## Try an approved memory

1. Under **Memory**, choose **Follow a friend**. Review the draft “Mira is friends with Leo. Leo lives in Perth.” Choose **Review facts**, check the source and select **Approve selected**.
2. Review and approve the next draft, which changes Perth to Hobart. Select **New chat with question**. The chat clears and “Where does Mira’s friend live?” becomes the new draft.
3. Select **Compare all 4**. Look under D for **Mira → friend → Leo → city → Hobart**. Use **Inspect** to see the actual prompt, model output IDs, cell ranks, revisions, skipped turns and timings. The comparison is read-only. It uses the same user turns and neutral prepared acknowledgements for every mode.
4. Ask B “Where does Leo live?” for a direct read. Try **Dispute a fact** in a fresh workspace. Approving a change clears chats and previous results. A pending conflict or correction also clears old replies to prevent them being reused as evidence.

**Combined (D)** is preselected in this new demo. A uses the writer alone, B reads approved fields directly, C follows visible relationships and D can also follow approved links. Each mode keeps a separate chat. New chat clears all messages, drafts, pending proposals and temporary links. Approved fields survive until forgotten or cleared. To review a statement after sending it, leave the composer empty and choose **Review last message**. Only user-authored text goes to review. Nothing is approved automatically.

**Generated** marks the actual model text. **Generated · checked** means the evidence verifier accepted the exact reply. **Checked from evidence** means the verifier supplied the displayed text. It may also give a clarification, an action or an unknown result. For a replacement, expand **Inspect** beneath the latest reply to compare it with the original draft. Ordinary conversation has one generated reply and no factual verdict. The single chat passes the displayed reply into the next turn. No chat content trains the model during use. Replay repeats the last input, replacing the result.

**Local snapshot** exports or restores approved memory only. Check the replacement fields before confirming. A failed save keeps the earlier approval. A damaged record disables memory until a valid snapshot is restored or the workspace is cleared. If storage is unavailable, the app labels the session temporary. Clearing this workspace cannot remove independently exported copies.

## Run and verify

Use Node 22.12+ and the local model export in `experiments/recall-six/v61/`. From the site root run

```powershell
npm ci
npm run build
npm start -- 4198
```

The preview reads the exact bytes behind **Download .softn**. If 4198 is occupied, use any free port and substitute the printed preview address in the tests. In a second shell, with Chrome and Python Playwright installed, run

```powershell
python -B tools/six-one-check.py --base http://127.0.0.1:4198 --output checks/recall-six-one/player
python -B tools/six-check.py --base http://127.0.0.1:4198 --output checks/recall-six-one/baseline
python -B tools/catalogue-check.py http://127.0.0.1:4198
python -B tools/nav-check.py http://127.0.0.1:4198
```

The new app ID is `com.neuralautomata.recall-six-one`. Its web host storage and the original [Recall 6](http://127.0.0.1:4198/softn/#recall-six) storage are separate. A plain file import uses the runtime’s archive-based identity. Use a validated local snapshot to transfer facts intentionally.

A source-only checkout without either `recall.bin` or `writer.json` in the new directory builds the original apps. Installing both files adds the new entry and increases the SoftN catalogue from 45 to 46 apps. An incomplete export, a mismatched digest, a wrong length or a copy of the old model blocks the build. Keep the original Recall Chat assets in place. The 6.1 packager reuses the original decoder and tokenizer. No test labels, training rows, credentials, auxiliary selector or second model are in the archive.

## Local verification

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| Recall 6.1 SoftN archive | 46,061,904 | `b399cc6295f0a0bb5f90a689d2adcd03bcf86a5bbb8bb87dc60c645b2633b4d8` |
| Refined writer | 50,050,848 | `cbdb9becb6e4e5f01f8fe75fa3d166d9e2e6d3981a7762775da68d282ac43ad0` |
| Original Recall 6 archive | 46,069,886 | `0262bef58b0c313437cace21a9089f7af0fa521d5d38efe51cadff20ad09d2ee` |

The test exercises the real bundled SIMD writer in SoftN Container 0.0.70 JavaScript lite using headless Chrome. It blocks the network after loading the local player and archive. Browser reload temporarily restores access to local files. The import uses the same runtime API with raw file bytes. A separate desktop player release has not been tested. The harness verifies the browser’s conversational output IDs against the trained writer in Node WASM. It also checks approval, correction, replay, cancellation, storage errors, erasure, restoration, damaged snapshots, simulated SIMD failure, keyboard operation, screen-reader names and reduced motion.

All four sessions passed with identical generated IDs and text for ten conversations or follow-up turns and the four post-reset replies. The browser generated “Hey mate! How’s it going?” after “g’day mate” and “Of course. I’m glad you told me.” after “thanks for listening”. Ten desktop chat turns matched the independent Node decoder. No network requests followed the offline cutoffs. The catalogue and forward and backward navigation checks passed at both tested widths.

On desktop, D generated “Leo lives in Perth.” before correction. After the approved change and reset it generated “Leo lives in Hobart.” on every device profile. The checker accepted both statements verbatim. A, B and C each generated “I don’t have live updates here.” They had no complete route to the saved city. C’s display instead reported the missing friend link.

### Measured performance

The refined archive was built from an isolated source copy using the local npm cache. Only the packed writer differs from the earlier 6.1 package (`player/final/PLAYER.md`). The ten conversation probes gave identical tokens across both versions.

On a Ryzen 9 9950X3D running Chrome 159.0.8154.113 with other local research jobs active, model readiness took 2,062 ms at 1366 px, 1,170 ms at 390 px, 1,065 ms at 320 px and 1,046 ms on a 390 px file import. These are single cold starts. The 40 scripted chat turns had 3–61 input and 8–24 generated tokens. Median and 95th percentile turn times were 618 and 3,565 ms. The desktop run coincided with heavier CPU use. These measurements include machine load and should not be used to rank the two checkpoints on speed.

The following separate measurements use 16 greedy completions on the post-reset question. A, B and C each had 14 input and 12 generated tokens. D had 31 input and 9 generated tokens. Counts exclude the final stop marker. Turn time includes lookup, generation, checks and rendering calls. Throughput includes prompt processing. Four D path resolutions took 26.3–34.5 ms.

| Post-reset comparison | Median | 95th percentile |
| --- | ---: | ---: |
| First token | 191.8 ms | 2,022.1 ms |
| Lookup including modes without reads | 0.1 ms | 34.5 ms |
| Complete turn | 350.9 ms | 2,731.0 ms |
| Generated tokens per second | 34.53 | 42.60 |

The WASM decoder allocates 214,499,328 bytes. Summed browser process memory after comparison ranged from 920 to 1,009 MiB, including browser overhead and potentially duplicated shared pages. Isolated peak app memory was unavailable. Browser records (`player/refined/browser.json`) contain prompts, token IDs, generated text and timing details.
