# Recall 6.3 · Following the conversation

[Open the demo](https://neuralautomata.com/softn/#recall-six-three) · [Download the SoftN app](https://neuralautomata.com/downloads/recall-six-three.softn) · [Read the evaluation](eval/README.md) · [Compare with 6.2](../v62/README.md)

## Try it in a few minutes

1. Open **Ask another way**. Send “I’m based in Perth. Nora calls Cairns home.” Ask “Which city is Nora in?” and then “And me?” Try changing a name and asking in your own words.
2. Start a **New chat** and try **Switch topics**. Introduce an interest, talk about learning it and change the subject. Ask what you talked about first.
3. Choose **A longer chat** to see how a fact can outlast the text the writer can read at once. When you return to Nora, check the message number beside the answer. Open **Inspect** to see the evidence, the writer’s exact input and its draft.

Use fictional details. **Send** keeps your message in this chat. **Review facts** lets you check and approve individual details for later chats. Only approved facts survive a new chat. Each released app has its own storage. A downloaded file import and the website also use separate storage. Anyone who can access the browser profile or an exported snapshot could read saved facts.

## Three questions

**Can the writer ask a more relevant follow-up?** A repeated question about a favourite part can sound plausible for almost any hobby. This time the training data couples replies with the kind of activity, how the user introduces it and what they say next. Some examples ask about a project, a practice session or a route. Others simply acknowledge a feeling or let the user speak. These examples train the model offline. At runtime the writer generates social replies one token at a time.

**Can Recall handle an unfamiliar way of saying the same thing?** We varied both the statements and the questions. The [reader](chat.mjs) also recognises more English expressions for a limited set of facts. For example, “Nora calls Cairns home” and “Nora lives in Cairns” can supply the same city. The model can still guess when an expression lies outside those patterns. Inspect the evidence before relying on an answer.

**Can it come back to a detail after a detour?** The writer still has room for 160 input tokens, including evidence and up to 12 recent exchanges. In Graph and Combined modes a separate reader can search the last 64 user messages for supported statements. It inserts relevant evidence into the short prompt. Replies from the assistant cannot establish a fact. A review and approval are required to write to the persistent memory grid. [The continuity checks](CONTINUITY.md) cover the window boundary, revisions, conflicts and deletion.

## What the answers mean

The default **D Combined** joins the temporary conversation graph to approved memory cells. **A Transformer** lets you try recent text alone. **B Memory** can retrieve a single approved field. **C Graph** uses the visible chat without saved facts. The evidence checker can replace an unsupported draft with a supported answer or ask for clarification. That’s why the [benchmark tables](eval/README.md) keep writer drafts and displayed answers separate.

## What improved, and where it struggled

We fixed the questions before scoring the new model. The [comparison](eval/README.md) includes 220 new turns and 114 from the previous release. Both chat versions used their own displayed replies as conversation history. These are scripted English examples. No human fluency ratings have been collected.

| Measure | 6.2 | 6.3 |
| --- | ---: | ---: |
| Different wording, correct writer drafts | 36/48 | 48/48 |
| Different wording, verified answers shown | 8/48 | 30/48 |
| Earlier details recovered after at least 11 intervening exchanges | 0/18 | 17/18 |
| Different three-word openings across 40 social replies | 12 | 24 |
| Repeated replies within the same chat | 6 | 1 |
| Prior factual challenge, verified answers shown | 76/76 | 76/76 |
| Older reasoning test, both raw answers correct in each pair | 477/500 | 455/500 |
| Same paired test after evidence checking | 500/500 | 500/500 |

**Where did the gains come from?** We replayed the same factual inputs with both writers. When both received the old inputs, the new writer improved from 36 to 46 correct drafts across the 48 wording changes. On delayed facts, either writer scored 0/18 with the old inputs and 17/18 with the new inputs. The longer history reader supplied the decisive evidence in that test.

**Why only 30 answers when all 48 drafts were correct?** The reader could not substantiate 18 of the answers from the phrasing used. The app withheld those guesses. It can also catch a mistake. In the guided detour the writer drafted “You live in Nora.” The reader had retrieved the original statement about Nora, so the checker displayed “Nora lives in Cairns.”

**Does more variety mean better conversation?** Some follow-ups used related words and others lost the subject. Explicit topic-word matches fell from 26 to 14 of 40, and the cue for a topical response with new content barely changed, from 12 to 13. Both versions asked questions in 38 of 40 displayed replies. The next study should measure when a simple acknowledgement would be more helpful than another question, while keeping the paired reasoning test as a check on regressions.

## A conversation in both releases

These are actual replies in two fresh Combined chats. Both started with “hey”. Each version saw its own displayed answers on the next turn. This is an illustration using familiar training topics, separate from the scored challenges.

| User message | Recall 6.2 | Recall 6.3 |
| --- | --- | --- |
| I’ve been getting into photography. | How did you get into photography? | Do you take more photos of people or places? |
| I’m still learning. | How did you get into photography? | Is there a part of photography you’d like to get better at? |
| Let’s talk about music instead. | Sure! What interests you about music? | Sure! Who have you been listening to lately? |
| What did we talk about first? | I don’t know. That request is outside the supported facts. | We were talking about photography. |

In a second sequence, gardening led to “What are you growing at the moment?” and reading to “What are you reading at the moment?” The vocabulary changes with the activity, but the same structure still repeats. Short, supported interests are easier than a story with several events or an unexpected change of subject.

## Training

This release continues the project’s scratch-trained 49,750,400-parameter writer from the [packed 6.2 model](../v62/writer.json). The [generator](lessons63.py) uses original fictional dialogue, reworded statements, corrections and earlier tasks. It reads no evaluation transcripts or private chats. These are generated training examples with repeated patterns. They are not a count of independent human conversations.

The [trainer](adapt.py) used 193,980 training examples, 2,109,254 supervised reply tokens per pass and 3,904 development examples. It excluded exact development inputs from training. We used seed 631409, AdamW, batch size 112, peak learning rate 0.000026 and BF16 on CUDA. Development loss per reply token went from 0.6542 to 0.0960 at 1,732 updates, then to 0.1033 at 3,464. The lower loss selected epoch one.

[Model selection](choose.py) interpolated the weights between 6.2 and the first adapted checkpoint. Each candidate was quantised before scoring. Within each group we averaged exact greedy reply match rates across generated tasks. Earlier tasks had 40% of the weight and each new group had 20%. This is a training diagnostic. Many perfectly good social replies can differ from a single reference answer.

| Fraction of update | Earlier tasks | Dialogue | Wording | Context | Weighted score |
| ---: | ---: | ---: | ---: | ---: | ---: |
| Original 6.2 | 90.89% | 11.81% | 22.99% | 86.48% | 60.61% |
| 40% | 89.30% | 16.12% | 47.92% | 90.37% | 66.60% |
| 55% | 89.42% | 62.12% | 83.82% | 93.88% | 83.73% |
| 70% | 88.04% | 63.48% | 83.17% | 94.06% | 83.36% |
| **85%** | **86.13%** | **69.62%** | **85.76%** | **93.89%** | **84.31%** |
| 100% | 85.21% | 69.00% | 85.11% | 92.11% | 83.33% |

The final SoftN archive carries a single model, the project’s tokenizer and its ZIPP WebAssembly SIMD decoder. The top-level SHA-256 in [writer.json](writer.json) identifies the exported weights. `interpolation.parent` identifies the selected epoch before interpolation. The chat changes memory when you approve a fact. It does not retrain the writer on the device.

## Build and reproduce

Run these commands at the website repository root with Node 22.12 or newer. Both packed writers needed for the comparison are included.

```powershell
npm ci
npm run build
npm run test:recall-six-three
npm start -- 4203
```

Open [the local player](http://127.0.0.1:4203/softn/#recall-six-three). See [player checks](PLAYER.md) for the browser tests and [evaluation instructions](eval/README.md) for the comparison protocol.

The research scripts use Python 3.11, PyTorch 2.11.0, NumPy 2.4.3 and tokenizers 0.22.2. Choose a fresh output directory for each study. Use `cpu` in place of `cuda:0` if needed. Hardware and runtime differences can affect the last digits and model selection.

```powershell
npm run eval:recall-six-three -- --smoke --device cpu --out checks/63/smoke
npm run eval:recall-six-three -- --full --device cuda:0 --out checks/63/full
npm run train:recall-six-three -- --device cuda:0 --out checks/63/train
npm run select:recall-six-three -- --device cuda:0 --input checks/63/train --out checks/63/selected
```

Training and selection produce a separate candidate. To test it in the app, copy its matching `recall.bin` and `writer.json` to `experiments/recall-six/v63/` in a separate checkout, rebuild and rerun the tests.
