# Recall 7.1 in SoftN

[Open the local app](http://127.0.0.1:4212/softn/#recall-seven-one) · [Download the SoftN package](http://127.0.0.1:4212/downloads/recall-seven-one.softn) · [Open 7.0](http://127.0.0.1:4212/softn/#recall-seven)

Can a chat model remember the new name of a project after the conversation moves on? Start in **D Combined**. Choose **Rename a project** and press **Send** for each line. Every line is editable. Try a different name on a second run.

## Watch the name change

1. Introduce stained glass and call your project Lantern. Open **Chat details** above the conversation. It should show the name and the message it came from.
2. Rename the project Aurora. Mention the late train. Leave **Chat details** open and watch which name survives the interruption.
3. Ask “What did I call my project?” Open **Inspect**. Look for Aurora in the writer input, the original draft and the displayed answer. Finding the right message is only the first step.
4. Switch to canoeing. Ask for a question about the first topic. Does the reply return to stained glass?

Choose **Compare 7.1 and 7.0 readers** under a reply. Both runs use the **same 7.1 writer**, conversation and question. The earlier reader has its own reminders and checking rules. It skips the new review for indirect corrections. Both readers respect the same withdrawal requests here. Compare the actual inputs before drawing conclusions about the new reminder model. The comparison leaves your chat and approved memory unchanged. Use [the separate 7.0 app](http://127.0.0.1:4212/softn/#recall-seven) to try the old writer too.

In the tested conversation the 7.1 writer drafted “You called it Aurora.” with **both** readers. The 7.0 checker declined to answer. The 7.1 checker accepted the name. On the first-topic question the 7.1 draft asked about canoeing. The checker replaced it with “What got you interested in making stained glass?” The correct replies came from different parts of the app.

For a longer test, choose **Beyond 12 turns** in **More to try**. The first message names a project. Twelve more exchanges take the chat elsewhere. By the final question the writer can no longer see the first exchange in its recent conversation. Check whether the reader brings the name back.

With the 7.1 reader, the writer drafted “You called it Lantern.” With the 7.0 reader the same writer guessed “Dolphins”, a word from the detour. The earlier checker declined to answer.

## When the old answer might be wrong

**Chat details** shows guesses. A project name can stay there even when a later message casts doubt on it. In C and D, a final check can withdraw a proposed title or city and ask for clarification. It leaves the draft visible. **Possible change** identifies the later message. Open **Inspect** to read it.

- **A different title** introduces Lantern, then says “We decided on Midnight instead.” Ask for the project name. Confirm with “I renamed it Midnight.” and ask again.
- **Ava moved** introduces Boston, then reports “I was wrong about Ava. She moved to Paris last week.” Ask where Ava lives, compare the readers, then confirm both the name and city together.

In both tests, Recall asked for clarification first, then used the fourth message to answer Midnight and Paris respectively. The earlier reader repeated Boston after Ava’s move. The check uses wording patterns. It can miss indirect changes or ask for confirmation unnecessarily. A clarification leaves approved memory unchanged.

## When is a reminder useful?

The reader in C and D considers up to 64 messages you sent. **Chat details** shows its current interpretation. **Inspect** shows what it knew before the selected message. Check the message numbers when the topic or project changes.

The app uses rules and a small trained network to decide whether to add a reminder. The network takes 13 inputs, has eight hidden units and uses 121 parameters including biases. It considers factors such as the age of a detail and whether it is already visible. Its score estimates whether to send a reminder. A high score gives no guarantee that the answer will be correct.

Choose **Need a reminder?** First ask for a question about kayaking by name. The writer already has the word in your request. Then switch to canoeing and ask for a question about the first topic. Compare **Inspect** on those two turns. Look for the reminder decision and the exact words the writer received.

In this run the network withheld the first reminder and sent “Topic: kayaking” on the second request. Both drafts asked about kayaking. The second asked “What do you enjoy about kayaking?”

Try **Back in the boat**. Ask for advice, interrupt the chat and return to kayaking. Check whether the tip helps with water splashing into the boat. A reply can mention a boat and still miss the problem. Ask the reader to forget a topic. Inspect the next reply to see which previous messages reached the writer. The words remain visible in the open chat.

**Advice is unreliable.** On the first request, the writer suggested making water “moisture-resistant”. The checker offered a generic goal. After the interruption both readers let the nonsensical reply “You could keep the water short of the boat in the boat.” through unchanged. Use this example to examine errors. Do not rely on these tips for real activities.

Try **Where is Élodie?** to test exact spelling. First ask where Mia’s friend lives. Then tell the app that Élodie lives in Gdańsk and ask the same question. **Compare direct copy on and off** keeps generated tokens fixed. Both sides have a checker. A correct final spelling can come from either the checker or the direct copy step.

In this test the writer asked for Élodie’s city correctly, then garbled the spelling of Gdańsk once the city was provided. Both final replies restored the exact spelling. Open the draft to see the difference.

## Ask Recall to drop a detail

Choose **Drop a detail**. Name a fictional project, then send “Could you drop the project title from our chat, please?” Check for **Topic dropped**. When the app recognises a withdrawal, it stops using **all earlier exchanges in that mode**, including your request and the corresponding replies. The writer sees a neutral request. On later turns, Inspect may show empty placeholders and “Please forget that.” to preserve message numbers.

The old messages remain visible. **New chat** clears open conversations. Use **Delete** for an existing saved chat and **Forget** for each approved fact. B and D can still read approved facts. Other modes and exported files keep their own copies. Wording rules can miss requests. Use fictional details and the explicit controls when you want to clear data.

In an extra test, we asked for the title before sending the withdrawal, so both our message and the reply contained Lantern. On the next question neither reader saw that title. A invented “Premier”. The writer in C and D invented “Declaration”, and both final replies declined to use the earlier detail. Masking a conversation cannot prevent a model from guessing.

## Save one chat here

Use fictional details. Anyone who can access this browser profile may be able to read what you save.

1. In C or D, send a few messages. Try saving after the interruption in **Rename a project**.
2. Under **Saved chat**, choose **Save chat** and confirm. This stores the sent messages and displayed replies for one conversation of 1–64 exchanges. After a recognised withdrawal, only exchanges after that request can be saved. Saving is disabled until you send another message. A saved exchange can include personal details even if you never approved them as facts. Drafts, inspection panels and guide progress are excluded.
3. Reload the app. It opens with an empty chat. Choose **Resume** to rebuild the conversation and its topic details, then type “What did I call my project?” A resumed reply is a transcript entry. Only new replies have a fresh inspection record.
4. Choose **Replace** to update your saved copy. No later turns are saved automatically. **Delete** removes the saved copy and leaves the open chat and approved facts intact.

Resume requires an empty destination chat and a blank draft. **New chat** clears every open mode and unsent draft. It keeps the saved conversation and approved facts. **Clear workspace** removes all of them in this edition. A request to forget a topic inside the chat cannot delete a saved record.

## Compare approved memory

Choose **Correct a city**. Review and approve Adelaide, then approve the correction to Wellington. Choose **New chat and ask**, then **Compare all 4**. Only B and D can use approved facts. A sees recent text. C can use the current chat. The comparison replaces earlier generated replies with “Okay.” so each mode starts from the same user messages.

**Local snapshot** transfers approved facts separately from saved chats. Review a snapshot before restoring it. Restoring it replaces approved memory and clears open chats. Exported copies survive a workspace reset. Each edition has separate storage, and a raw import can have its own storage as well.

In the test, B and D both answered Wellington. C said the city was unknown. A invented a location in the United States. The comparison shows why an answer should be checked against a specific source.

## How it runs

SoftN runs the player locally using the [ZIPP WebAssembly decoder](../v66/KERNEL.md). The 249,073,920-parameter writer uses packed ternary linear weights with learned scales and signed eight-bit embeddings. Its input budget is 160 tokens including up to 12 recent exchanges, cues and the question. Replies are limited to 96 tokens. The package includes the 15,171-parameter reader, the 41,216-parameter response classifier and the reminder model. The app requests no network permissions.

## Browser measurements

The downloadable app is 56,513,200 bytes. Its contents total 63,610,761 bytes unpacked. Both fit the 64 MiB limit. The WebAssembly decoder allocates 100,335,616 bytes. The browser and SoftN use additional memory. The previous 57 app downloads retained their original SHA-256 hashes.

The same 24 prompts and mode choices were tested on desktop in each edition. The 7.1 run also included 14 comparison generations, excluded from the timings. These are single runs. The final 7.1 desktop check shared the computer with other browser tests, including three more inference sessions. The two runs cannot establish a speed change.

| Edition | Startup | Median first token | Median turn | 95th percentile turn | Median tokens/s |
|---|---:|---:|---:|---:|---:|
| 7.0 | 2.08 s | 616 ms | 1.26 s | 3.56 s | 10.3 |
| 7.1 | 2.25 s | 872 ms | 1.46 s | 3.44 s | 7.6 |

Independent Node runs reproduced the generated tokens in all 24 desktop cases for 7.0 and all 38 for 7.1. The 7.1 replay also matched the writer inputs, displayed replies and verification flags. The historical comparison matched the previous reader when given the same protected history. These checks establish reproducibility. A poor answer can be reproduced just as reliably as a good one.

Four offline sessions produced the same inputs, generated tokens, drafts, displayed replies and marked sources for all 38 cases. Three used the website at 1,366, 390 and 320 pixels wide. The fourth opened the downloaded SoftN file at 320 pixels. These are 152 runs of the same 38 cases in Chrome 159 on Windows. The narrow views simulate phone layouts.

Separate checks covered the 14-turn return, reminders, both corrections and withdrawals. C in the imported app and D in the website player resumed the saved chat and answered Aurora. Repeated withdrawals in C left only the last new exchange eligible for saving. Tests also covered isolated storage, rejected writes, rollback, damaged data, temporary storage and unavailable WebAssembly SIMD.

Browser checks covered navigation, search and pagination across 58 SoftN apps and 40 studies. Approved fact snapshots transferred between 7.0 and 7.1 in both directions after manual confirmation.

## Reproduce

With both trained exports installed, run `npm run build` and `npm start -- 4212` from the website repository. Use a second terminal with Python Playwright and Chrome installed. Choose fresh output directories for each run.

```powershell
npm run test:recall-seven-one
python -B -u tools/seven-one-check.py --control --output checks/71/control
python -B -u tools/seven-one-check.py --output checks/71/browser
python -B -u tools/catalogue-check.py http://127.0.0.1:4212
python -B -u tools/nav-check.py http://127.0.0.1:4212
```
