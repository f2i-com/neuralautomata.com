# How Recall 7.1 chooses a reminder

The writer sees at most 160 input tokens. A separate reader in C and D can look back through the last 64 exchanges. It first finds a phrase in a user message. A small neural network then decides whether repeating that phrase in the writer’s input is likely to be redundant.

A useful way to test the distinction is to ask what you called a project. Rename it, discuss something else and ask again. **Chat details** shows the latest interpretation of the transcript. **Inspect** shows the evidence, the actual writer input and the answer for a particular turn. The [player guide](PLAYER.md) includes an editable example.

## Three different operations

1. **Find evidence.** The [conversation state](state.mjs) is reconstructed from user messages on each turn. It tracks a first, previous and current activity, the last explicit switch, one project name and candidate details associated with an activity. Each reference includes the original turn and literal character offsets. The reader handles a limited set of English phrases. It can distinguish a rename from a second, conflicting assertion. When it recognises a retraction it removes the indicated candidate. It can pause during a digression and look up a previously named subject when asked. If the start of the chat has fallen outside the 64-exchange window, the new state leaves the first subject unknown.
2. **Choose writer input.** The [router](context.mjs) checks the request, scope and source before calling the [gate](gate.mjs). The gate has two choices, send and withhold. Sending repeats an eligible user phrase. Withholding leaves it out of the added reminder. A phrase may still occur in the recent dialogue or the current question. A reminder that would evict another message or exceed the reserved budget is omitted in full.
3. **Check the reply.** The [chat wrapper](chat.mjs) retains the free draft and runs the existing workspace and display checks. For a new direct recollection it also checks the source range and matches the draft against short allowed forms. When a draft differs, the display can insert the exact supported value and labels that change. Questions about a missing or conflicting value stay unverified. An ordinary conversational suggestion or follow-up remains unverified even when its prompt includes a real detail. An unsupported reply cannot set the topic, change a project name or write to approved memory.

The source ranges use JavaScript UTF-16 offsets, with the end excluded. A direct project answer can use a name found outside the writer’s recent text. For example, after “I named my project Seagrass.” then “I renamed the project Driftwood.” the eligible name is **Driftwood**, from the second user message. The direct question may reach the writer as

```text
Project: Driftwood
What did I call my project?
```

A subject reminder uses `Topic: <subject>`. An invitation to ask a question can add `[ask]` above that line. For advice, the reader can add `[suggest]` followed by `Earlier: <user sentence>`. No part of an assistant response supplies those phrases. Assistant replies can affect how many earlier exchanges fit and can influence ordinary text generation. The prior graph, source copying, preference handling and compatible topic checks still use their own evidence and prompt formats.

## What the network learned

The [training script](train-gate.mjs) generates 4,000 training scenarios and 1,000 separate checks. Their vocabularies, introductory phrases, short problem descriptions, requests and filler exchanges vary by split. The generator knows which message carries the requested detail and how many messages fit without a reminder. It labels a cue as useful when the question does not already give the detail and one of these conditions holds.

- It is a direct recollection, project name or concrete problem.
- The relevant subject has left the writer’s recent history.
- Two activities compete for attention in that history.

The gate receives 13 numerical features covering visibility, words shared with the request, competing activities, interruptions, relative topic position, request type, candidate type, contrast words, age and size. It has eight hidden units with tanh activations, a sigmoid output and 121 parameters including biases. Training uses stochastic gradient descent for 24 passes with seed 715069. The initial learning rate is 0.03, divided by `1 + 0.08 × epoch` starting at epoch zero. A score of at least 0.5 favours sending. The decision score measures agreement with the synthetic routing objective. It is not a probability that an answer will be correct.

| Policy | Matches out of 1,000 | Unnecessary sends | Missed sends |
|---|---:|---:|---:|
| Learned gate | 1,000 | 0 | 0 |
| Simple visibility heuristic | 755 | 190 | 55 |
| Always send | 625 | 375 | 0 |
| Never send | 375 | 0 | 625 |
| Same training with shuffled labels | 625 | 375 | 0 |

These numbers measure imitation of a simple rule. The generator supplies known targets, and the features closely mirror its rule. A direct implementation of that rule would also score 1,000. These checks say little about whether the rule helps the writer, whether the reader chose the right phrase in an unfamiliar conversation or whether a user finds a suggestion helpful. Those questions require separate end-to-end comparisons. The visibility heuristic in the table sends when the source is outside the recent text, a competing activity or interruption exists, or the candidate is a project or detail.

## Memory boundaries

The reader uses no hidden conversation database. A saved chat contains visible user and assistant messages and its mode. **Saving a chat is explicit.** Restoring the transcript reconstructs the state from the user messages. The reader accepts 1–64 exchange pairs in mode C or D, rejects invalid structures and checks a fingerprint for accidental corruption. The fingerprint cannot authenticate an author. Imported words are as trustworthy as the person supplying the transcript.

A request to forget can suppress earlier material for this conversational route. It does not erase a visible message, approved fact, exported document or older saved copy. A user who wants to remove that material should clear the relevant records too. The saved conversation and approved memory are separate. A new chat has no prior transcript by default. D can still read explicitly approved facts. Modes A and B retain their earlier behavior.

There are real limits. This reader tracks one project name at a time. It can abstain on an old name, multiple possible referents or unfamiliar wording. It can also miss an edit or read an ordinary update as a topic switch. The checker supports narrow literal answers, with a simple possessive change for a speaker’s “my” phrase. A verified answer means that the reader found a supporting user statement. It does not independently establish the truth of that statement.

## Reproduce

Use the site root and a fresh output directory. No GPU, writer generation or external model is required.

```powershell
$v = "experiments/recall-six/v71"
node "$v/train-gate.mjs" ../recall71-work/reader-replay
node "$v/reader-test.mjs"
```

The training command writes the two scenario files, weights and `receipt.json`. It checks the regenerated module against [the installed weights](gate-weights.mjs) byte for byte. The receipt records the data, source and weight hashes, training settings, counts by kind and control results. The installed weight module SHA-256 is `4335755f4a33d018631a0aded6ccf256db359cfddd0a21db70f40230ed8e373a`. The [reader tests](reader-test.mjs) include 103 turn checks plus transcript validation, stale memory, altered sources, refusals and compatibility cases. Deliberately wrong drafts in these tests exercise display code only.

Use `opt.gate` with `learned`, `heuristic`, `always` or `never` to change the decision for an eligible reminder. Each setting respects the same source, privacy and token limits. The separate `opt.contextOff: true` comparison restores the whole reviewed 7.0 reader and checker, including their earlier reminders. It keeps the current writer. The two comparisons answer different questions.
