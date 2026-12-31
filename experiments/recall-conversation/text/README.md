# Train a small language model on your own sentences

Open [Write](https://neuralautomata.com/experiments/recall-conversation/?mode=write) or select **Write** in the offline or SoftN app. Try fictional examples. The app trains in JavaScript on the current device. Reloading clears this model, its draft and the training text. Open memory and Discovery have their own local saves.

## A five-minute experiment

1. Choose **Memory test**. The eight sentences give four people a fruit each in two ways. The short and long versions agree.
2. Type “Mira likes” in **Start with**, then choose **Train & write**. The model starts with random weights on every training run. It makes 16 passes, one update per target word or stop token. The loss reports how surprised the model was on average by its training targets.
3. Check the proposed ending for each line. The test takes the highest scoring token. **Write again** samples from the learned distribution, so a draft can differ. The percentages show the original probabilities before temperature sampling. Neither score tells you whether something is true.
4. Change the opening to “Mira usually asks for” and choose **Write again**. Try “Leo usually asks for”. Both openings end in the same three words. The model now has exactly the same prediction probabilities for both people. Check the individual endings to see the resulting ambiguity.
5. Replace the sentences with your own and train again. Try short examples such as “Uma visits Kyoto.” and “Jae visits Perth.” Repeat each in different contexts, change one city, then compare the results. If an opening uses a new word, add it to the training text and retrain.
6. In **Open memory**, teach or correct a fact. Return to **Write** and compare the sentence from the saved record with one generated after **Use saved facts** and **Train & write**. The training text is a snapshot of up to ten records, prioritising the selected person. Correcting memory changes the retrieved wording immediately. Recopy the records to update that snapshot.

## How to build it

The [implementation](network.mjs) uses a small feed-forward neural language model inspired by [Bengio and colleagues](https://www.jmlr.org/papers/v3/bengio03a.html). It learns word vectors and next-word probabilities together.

1. Split at sentence endings and line breaks. Use a case-insensitive vocabulary, retain the first spelling, pad each sentence with start symbols and teach an explicit stop. The demo accepts 2–2,600 characters subject to a minimum of two non-empty sentences, at most 96 different words and 288 targets including stops. Tokens are limited to 40 characters. Openings accept up to eight words from the vocabulary.
2. Look up six numbers per word for the three most recent tokens. Concatenate the vectors and pass them through 16 tanh units. A softmax over words and stop assigns probabilities to the next token.
3. Shuffle examples with a reproducible seed. Minimise cross-entropy by backpropagation with per-parameter accumulated squared gradients. With the example text, 718 adjustable numbers participate. The exact size depends on the vocabulary.
4. Choose a word, shift the context and repeat until stop or 22 generated tokens. The UI samples at temperature 0.8 and can skip an empty or immediately repeated draft up to five times. The recorded benchmark uses direct samples without retries. The exact-repeat label compares tokenised sentences ignoring case and punctuation.
5. Store user-approved facts separately. The [other writer](../writer/README.md) learns wording and copies values into checked slots. Separating copying from generation is also explored in [pointer-generator networks](https://arxiv.org/abs/1704.04368). Here the copy and validation steps are explicit code. A draft never automatically enters either memory.

## What did training achieve?

Run `node text/check.mjs` from the project root to repeat [the recorded tests](results.json). The eight-name benchmark uses 32 seeded retrainings with different mappings. Each mapping has a short and a long form in the training text. The most probable next word was right on 222/256 short and 32/256 long cues. The long form gives the same scores for eight different names, so exactly one of eight can be right. These are training recall measurements. They say nothing about unseen questions.

With the eight starter art sentences, 12/40 samples exactly repeated training sentences. Some other outputs assigned a scene to a different person. Recombination alone is weak evidence of understanding.

## The next model to test

Keep the current task as a control. Replace the fixed window with a small recurrent network and train on many procedurally generated stories with varying names, objects and word order. Split by whole story, name and sentence construction before training. Reserve corrections, unknown facts and longer stories for the final test. Compare three versions with the same questions and grading.

- A recurrent writer that carries a hidden state across the story.
- The same writer with access to the exact record retrieved by Recall.
- The same writer with an intentionally missing or out-of-date record.

Score held-out answers, unsupported details, appropriate requests for clarification, recovery after a correction, parameters, latency and memory cost. Check whether a draft actually follows a changed fact by changing just that fact and repeating the identical question. Require human approval before saving proposed facts from prose. This is a proposed follow-up experiment.
