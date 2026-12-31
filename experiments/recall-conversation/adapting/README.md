# Teaching Recall a new expression

Open the [Chat demo](https://neuralautomata.com/experiments/recall-conversation/). Review the example and approve the four facts. Select **City**, leave “Where is [name]’s home base?” in the question box, choose **Train phrase** and then **Try it**. Ask “What is Mira’s home base?” The subject is different but the mapping to city should still work. Choose **Correction**, approve the new city and ask about Leo again. The learned wording still applies to the updated record.

### What is learned?

- The [free writer](../free/README.md) is a small decoder-only Transformer trained from random initialisation on project dialogues. The [Everyday model](../social/README.md) uses a separate neural classifier and a checked recurrent writer. Both train offline. Neither updates its weights from unreviewed user messages.
- The [reader](../reading/README.md) learns to identify a person, value and relation in a sentence. A local filter withholds some uncertain phrases. The user reviews every proposed addition. A high score can still hide a mistake. For example, a visit to a city can be misread as residence.
- [Learned expressions](learn.mjs) use a sparse six-way classifier trained in the browser. A frozen 64-dimensional embedding from our social encoder is combined with normalised word, word-pair and character-trigram features. New vocabulary can add new weights. Every new example triggers 12 passes of cross-entropy training from zero on all approved examples, up to 20. This is a bounded rehearsal experiment. The saved data consists of question patterns and fields. On reload the app fits them again. Forgetting a phrase removes it from the rehearsal set and fits the remaining examples again.
- The [router](dialogue.mjs) checks explicit field questions and [multi-step plans](../chains/README.md) before learned paraphrases. The learned route requires a supported field, one named person in memory, a sufficient logit margin and similarity to a training example. It cannot invent new relation types. The name placeholder is literal. Avoid putting additional personal details in a training pattern. These facts and patterns are separate from the conversation, which is cleared on reload.

### Language tests

Run these commands in the project root.

```sh
node adapting/test.mjs
node adapting/benchmark.mjs
node adapting/fresh.mjs
python -B free/overlap.py
```

The [phrase benchmark](benchmark.mjs) compares an unadapted parser, full rehearsal and a deliberately limited control that resets and fits just the latest example. Full rehearsal recalled 12 of 12 training phrases, versus 1 of 12 for the control. The new classifier handled 10 of 12 related paraphrases, declined all 12 negative prompts and left 12 previously supported questions intact. The fixed grammar has priority so retaining those controls is expected. This comparison tests retention of the reviewed set. It does not isolate catastrophic forgetting in a continuously fine-tuned language model.

For [Free reply](../free/README.md), the [twenty prompts and their criteria](fresh.json) were written separately from the data generator. We sampled one reply per message with seed 1. Four follow-ups include a preceding exchange and use seed 2. We then graded the transcripts against the stated criteria. Eleven of twenty passed, including the four follow-ups. “One more, please!” and “How about you?” occurred in training as final turns in other contexts. Excluding both leaves nine passes in eighteen cases with new final wording. All twenty complete prompts were absent from the training prefixes after applying the same vocabulary and truncation as inference. Read the [actual outputs and grades](fresh-results.json) to assess the judgement calls. One passing joke reused a pun, a suggestion of a photo walk failed the indoor-activity criterion and a response about pets failed a lottery-number question. This is a small manual relevance check, with no claim of unrestricted language understanding.

The manual grades apply to the archived checkpoint. If you refit the generator, save its results separately, write fresh criteria before looking at the responses and grade the new outputs. Do not reuse old grades on new outputs.
