# Recall 6.2 · Who are we talking about?

Start in mode D. Use fictional details. Open a review for “My name is Mia. I live in Perth. I like painting.” and approve all three rows. Open another review for “Actually, I live in Hobart.” and approve the changed city. Finally approve “Nora lives in Cairns. Owen lives in Darwin.”

## Try a conversation

| Ask | What to look for |
| --- | --- |
| What is my name? | Your name is Mia. |
| Where do I live? | You live in Hobart. |
| What do I like? | You like painting. |
| Where does Nora live? | Nora lives in Cairns. |
| What about Owen? | Owen lives in Darwin. |
| And me? | You live in Hobart. |

Now start a fresh conversation and mention both people in a single turn, “Nora lives in Cairns. Owen lives in Darwin.” Ask “Where do they live?” Recall should ask “Do you mean Nora or Owen?” Reply with one name to resolve the question. Clearing the conversation drops the reference to the last person. Approved facts remain until you forget them or clear the workspace.

## What the model does

The [reader](chat.mjs) follows a limited set of English phrasings. It tracks the person and question in recent user turns, so “What about Owen?” can inherit a question about a city. Generated replies stay in the writer's context but cannot supply evidence. The writer receives the retrieved evidence as text. The checker labels a supported draft **Verified writer** and can replace an unsupported draft with **Checked from evidence**. A clarification can come directly from the reader. A fluent reply alone does not establish that a memory was retrieved.

The [workspace](memory.mjs) stores one current value per subject and field. The speaker has a stable key, `You`. Changing your name leaves your other facts intact. A third person named Mia is tracked separately. The supported fields are name, city, hobby, job, pet, instrument and friend. Supported occupations, animals and instruments come from the existing Story vocabulary. A rejected proposal makes no persistent change, though visible statements can still inform that conversation.

Only approval writes a new fact. The workspace stages and checks an update before adopting it. A failed save leaves the prior state intact. Pending changes block use of affected keys. The reader checks the snapshot and cell dependencies again before showing an answer. A missing value cannot be reconstructed from the approval metadata alone.

## Reproduce the checks

From the website repository root, run `node experiments/recall-six/v62/continuity-test.mjs`. The [test](continuity-test.mjs) exercises the four modes, unsupported drafts, multiple people, corrections, missing cells, failed saves, stale results, reload and selective forgetting. With `recall.bin` present, the last section also prints the raw ZIPP writer draft, label and displayed reply for seven prompts.

In this release check, the writer's own drafts matched the supported answer on all five prompted facts, including both switches. The other two prompts exercised a casual greeting and an ambiguous pronoun. These examples are functional checks of the demonstration. They do not measure accuracy on new conversations.
