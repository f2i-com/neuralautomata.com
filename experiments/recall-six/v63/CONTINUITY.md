# Recall 6.3 · Picking up a conversation

[Open the SoftN demo](https://neuralautomata.com/softn/#recall-six-three) · [Read the browser checks](PLAYER.md) · [Read the evaluation](eval/README.md)

## A detour and a return

Try the following messages in **D · Combined**, using fictional information. Use **Send** for each one.

| Your message | What to look for |
| --- | --- |
| I’m based in Perth. Nora calls Cairns home. | Both statements are available in the current conversation. |
| Which city is Nora in? | Cairns. |
| And me? | Perth. The subject changed but the question stayed about cities. |
| I’ve been getting into photography. | The writer can ask a follow-up. |
| Can we switch to music? | The conversation moves to music. |
| What was that first topic? | Photography, taken from your own words. |
| Nora has relocated to Darwin. | An explicit move replaces the earlier city in this conversation. |
| Back to Nora, where’s home for her? | Darwin. The city comes from your update. |

Choose **Inspect** to see the supporting statement, the exact writer prompt and the draft. Try returning to Nora after a longer detour. If the writer has dropped the original exchange from its prompt, the reader can still supply the relevant fact. A correct answer can come from the checker even when the writer's draft was wrong.

Choose **New chat** and ask the city question again. Ordinary chat does not approve facts for future chats. To test durable memory, enter “People call me Ren. I keep a rabbit.” Choose **Review facts**, read the source for each row and approve only the details you want to keep. Start another new chat and ask “What name do I go by?” or “Which animal belongs to me?” Use **Forget** or **Clear workspace** to remove saved information. Manage exported copies separately.

## How the two history limits work

The [reader](chat.mjs) and [writer](../core.mjs) use different amounts of context.

- The writer receives at most 160 input tokens, taking up to 12 recent exchanges. In controlled comparisons up to 48 input tokens are reserved for evidence. A long question can leave less room. Evidence that cannot fit is omitted from the prompt and the checker can still consult the underlying evidence.
- For personal details, named people and explicit conversation topics, the reader can scan the most recent 64 user messages plus the current request. It reconstructs temporary records on each turn using user text only. A generated answer can affect the writer’s next draft. It cannot supply a fact or approval. Clearing the conversation drops the temporary records.
- The earlier planner still handles temporary events such as loans and day choices using recent text. The expanded window covers the profile, person and topic routes. Most free conversation relies on the writer’s short context.
- The [workspace](memory.mjs) accepts at most 64 approved keys on the 256-cell grid. The grid is independent of the 64-message scan. Saving requires a separate approval action. This release has its own snapshot schema and storage identity.

| Mode | Available evidence |
| --- | --- |
| A · Transformer | Recent writer text. |
| B · Memory | One direct approved field. Wording and context can identify the subject or flag a conflict. |
| C · Graph | User statements in the current conversation, including explicit topic references. |
| D · Combined | The graph plus approved memory. A query can follow up to four fields through friend links. |

## What can still go wrong

The reader combines English phrase patterns with the earlier vocabulary. It handles wording such as “calls Cairns home” and “earns a living as a nurse”. A visit, someone's birthplace or a wish to move does not establish a current city. A first or last topic refers to the first or last recognised topic within the available messages. It can miss an implied topic or mistake a description for a name. A review proposal is a suggestion and may be incorrect. Reject unwanted proposals explicitly. Natural-language refusals have limited coverage. For privacy, use fictional examples and select only what should persist.

The speaker's name, home city, job, hobby, pet, instrument and friend use one current value per field. Two conflicting statements can trigger a clarification. Explicit corrections can update temporary evidence. A conflict with an approved value requires review. Topic recaps can mention earlier interests without claiming that those interests are still current.

## Development checks

Run `node experiments/recall-six/v63/continuity-test.mjs` from the website repository. The [test](continuity-test.mjs) checks the 64th and 65th prior messages, source positions, topic changes, a long-delayed correction, an interrupted save, stale reads, erased cells, ambiguous pronouns, selective forgetting and a rejected proposal. Ten varied statement/question pairs are exercised through both chat and approval. It also injects false assistant messages and deliberately incorrect drafts to check how evidence is handled.

The scripted checks passed. The installed ZIPP writer answered all five profile and person-switch examples with supported drafts. A separate greeting and ambiguous pronoun exercise the conversation and clarification routes. These development examples check behaviour on known cases. See the [separate benchmark](eval/README.md) for comparisons between versions.
