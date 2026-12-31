# Recall · Conversation

[ZIPP](https://neuralautomata.com/experiments/recall-conversation/) · [SoftN](https://neuralautomata.com/softn/#recall-conversation) · [Online study](https://neuralautomata.com/experiments/recall-conversation/study.html) · [Download the offline kit](https://neuralautomata.com/downloads/recall-conversation.zip)

In the extracted kit use these local files. [Open the demo](index.html) · [Explore the evidence](study.html) · [Import the SoftN 2 app](dist/recall-conversation.softn)

The demo and recorded results viewer work offline from the extracted folder. The SoftN package contains just the app and the models it uses. This is an experimental build separate from the [published Recall 4.3 demo](https://neuralautomata.com/experiments/recall/). No cloud model, network account or training installation is required to try it.

## Chat

The [Zipp page](https://neuralautomata.com/experiments/recall-conversation/) and [SoftN edition](https://neuralautomata.com/softn/#recall-conversation) open in Chat in version 0.6.0. We trained all the conversational models from random weights on original project examples. The app works without a remote inference service or an additional model download.

- In **Free reply**, choose **A fox story**, then **Another one**. Inspect generation to step through individual tokens. The [decoder-only Transformer](free/README.md) learned to sample short replies from recent conversation. It has no approved response list. In **Everyday**, a [different model](social/README.md) predicts a topic and checks the generated response against reviewed wording.
- **Learn facts from language.** A [neural reader](reading/README.md) predicts a field, name and value for a sentence. Review the highlighted proposals and save only correct facts. Story and Chat share the same 64-key cellular memory. New chat and reload clear the conversation but keep approved facts and phrases.
- **Connect facts.** After saving the four sample records, ask where Mira’s friend lives. The [question planner](chains/README.md) carries one person’s name to the next read and checks the evidence. Use Correction and select Darwin. Ask again.
- **Learn new expressions.** Select City and train “Where is [name]’s home base?” using the [continual learning experiment](adapting/README.md). Try Leo and Mira. The browser trains a separate readout and practises previously taught questions. The generator's weights stay fixed during use.

To fit a new conversational model in a separate copy of the downloaded kit, see the [training recipe](free/README.md#reproduce). The [original dialogue examples](free/extra.json) are editable. After refitting, evaluate on new prompts before relying on a result. The included measurements describe the released weights.

## Story

[Story](story/README.md) is also available [directly](https://neuralautomata.com/experiments/recall-conversation/?mode=story). Try **Save 4 facts → Ask → Try a correction**. Select Darwin, save it, then ask the same question. Use **Earlier value** to test a deliberately outdated lookup or **New chat** to forget recent context and read only approved facts. **Long story** has 14 proposed facts. Check each page before saving to test the 12-fact limit.

- A [65,516-parameter GRU](recurrent/README.md) learns from synthetic stories, dialogue and question variants. It generates short answers with learned markers for copied names and values.
- A [rule-based reader](prose/README.md) proposes details in six fields for approval. A separate 16 × 16 grid persists the current records on this device. The model weights do not change when you edit a fact.
- The [paired benchmark](story/results.json) covers 648 trials from 72 fictional worlds. With an accurate lookup the writer answered all 72 corrected stories correctly. With a stale lookup it got all 72 wrong. The final check requested confirmation on all 216 faulty lookups. It can verify agreement with a record, but cannot establish truth.

The [online study](https://neuralautomata.com/experiments/recall-conversation/study.html) shows all nine conditions and a separately authored 24-passage challenge. To run the new tests, use `node recurrent/check.mjs`, `node prose/test.mjs`, `node story/test.mjs` and `node story/benchmark.mjs`. The full site checkout also supports `node story/test.mjs --zipp`.

## Discover

The [Discover board](https://neuralautomata.com/experiments/recall-conversation/?mode=discover) opens with twelve visits to a fictional arts centre. **Discover** tests three questions in a single stream of observations.

- Can the model infer who tends to work together? Ask about Mira with a cello, then change the object to a roller.
- Can it build useful concepts without category labels? Inspect the groups it learns from pairs of objects. Choose a group to see the source visits and the action seen most often.
- Can it make a prediction, check it and stop using a bad rule? Reveal visits 13–16 in order, then restart and change the partner on visit 7.

The [discovery study](discovery/README.md) scores the partner and action jointly before each observation. Over 4,608 synthetic visits the learner made 3,082 correct predictions, 116 errors and 1,410 abstentions. Copying the last matching visit made 3,597 correct predictions, 244 errors and 767 abstentions. The learner recovered all three object families cleanly in only 30 of 64 runs. Repeated meetings indicate an association in this data. They do not establish a social relationship.

## Write

[Try the two writers](https://neuralautomata.com/experiments/recall-conversation/?mode=write). The [7,425-parameter GRU](writer/README.md) chooses wording for facts read from Open memory. It trained on 42 examples with slots for details. The validator rejected 57 of 14,336 test drafts, which the app replaced with literal records. The tests use known constructions. An incorrect saved record can still lead to an incorrect sentence.

The [training walkthrough](text/README.md) explains how to train a second language model directly in the browser. Choose **Memory test** and **Train & write**, then inspect how often it recovers the last word in each sentence. Training and drafts last until reload. Neither writer saves generated claims as facts. The two writers and the discovery learner run separately from the conversation planner.

## Open memory

This mode has an independent memory. It can hold up to 64 named facts on a 16 × 16 grid. The app stores records as a person, a relation and a value. The person and relation determine placement. The value is literal text in the surviving cells. Open memory does not require a predefined list of relations. Open memory and Guided chat save separate boards, so testing damage here cannot alter Guided chat or Recall 4.3.

1. **Place a fact.** Choose Teach or type “Mira’s constellation is Lyra.” The two outlined cells show the latest copies. Correct it with “Actually, Mira’s constellation is Orion.” Ask “What is Mira’s constellation?” The exact field remains usable even if the neural vocabulary has never seen the word.
2. **Connect clues.** Ask “What does Mira’s tutor play?” The model matches tutor to mentor, follows Leo and then matches play to instrument. Choose Clarify to give Leo a sport as well. Choose one of the two fields and inspect the path. The app checks only fields for the current person. It never writes to a different label solely because two words are similar.
3. **Protect a memory.** Select Compare before sleeping to erase the same 60% of cells in two disposable copies, one given an extra sleep pass. Select Repair to restore cells from surviving neighbours. Select 100% to see the limit. The saved board remains intact. Sleep now runs on the real board. Turning idle sleep on replays pending writes after ten seconds without input while this mode is open. The switch resets on reload.

The [competitive grid](memory/README.md) adjusts 64 weights in each unit during placement and replay. Exact labels and generation checks prevent silently serving older versions. Sleep compresses the pending queue by merging references to the same key, rehearses surviving keys, and expands current values from two to four copies. It consumes more cell space for redundancy. It cannot recreate a value after all copies are erased.

The [36,528-parameter encoder](association/README.md) learns similarities from 621 short phrases. A small parser splits the name and field mentions. The Transformer handles familiar question forms. A separate encoder scores related terms against stored fields. The browser uses ZIPP matrix multiplication on the 48-dimensional vectors and a ZIPP graph for the Guided chat cells. SoftN and the offline kit use the same weights and decisions in portable JavaScript. The map’s online updates run in JavaScript in both players. A low or ambiguous score can trigger a request for a clearer question. This is a constrained English interface and can confidently misread unfamiliar requests.

The [placement experiment](memory/results.json) measured how often neighbouring occupied tiles shared a name or field. That happened for 60.6% of pairs on a learned map, 25.5% on a frozen map and 26.0% on random maps. The first candidate was correct on 3,072 of 3,072 lookups following edits and replay, versus 2,891 with copying alone. All methods eventually found every intact answer after checking labels. With half the cells erased randomly, 2,298 facts survived before sleep and 2,864 after sleep. Between two 50% hits, sleep preserved 2,674 facts versus 2,089 without repair. Concentrated damage can remove a whole neighbourhood.

After adjusting the acceptance policy on the first field test, the [separate follow-up](association/followup.json) used two candidates per prompt. It matched 24 of 24 combinations of familiar words. It declined ten of twelve unsupported or ambiguous prompts. Two produced an incorrect selection. The [open-interface checks](tools/open-check.mjs) cover five-step lookups, corrections and complete erasure in 24 scripted worlds. These are regression tests. The [interactive viewer](study.html) keeps storage, language and damage results separate.

The grid adapts the idea of competitive local learning from [Kohonen’s self-organising map](https://doi.org/10.1007/BF00337288). The encoder uses the vector comparison approach discussed in [Sentence-BERT](https://arxiv.org/abs/1908.10084). We trained a much smaller model on the project’s own examples. No external language model or service is needed.

## Guided chat

Switch to **Guided chat** for the earlier five-field experiment with named sources and explicit disagreement handling.

1. Choose **Ask first**. Mira’s friend is Leo. Choose **Follow up** to ask what he does. The app uses Leo as the subject. Choose **Repeat** to ask the same question about Eva.
2. Choose **5 steps**. Follow Mira → Leo → Nia → Finn → Eva → pilot. Choose **Correct**, then ask again. Only the last answer should change to baker.
3. Choose **Disagree**. Zoe and Sam report different cities for Leo. Inspect the two claims and choose one. The app retries the original question. Leave the dispute open if you are unsure.
4. Refresh and ask “Where does Mira’s friend live?” A new conversation starts without the earlier pronoun reference. The facts and source scores survive when local storage is available.
5. Try your own names. “Ari’s mentor is Jo.” “Jo lives in Lima.” “Where does Ari’s mentor live?” Use the pencil to edit a fact, or start with “Actually”. **Restore example** and **Clear memory** ask before replacing the whole local board.

Use fictional data. Each browser location and player has its own storage. Moving a file or using private browsing may start a fresh board. The app keeps a short list of recent turns in the current visit. The saved state includes the memory cells, spelling tables, source reports, corrections and integrity information. It is ordinary local application storage, with no privacy guarantee.

## What the model learns

The [four-layer causal Transformer](model/train.py) has **156,958 parameters**. It predicts an operation, an ordered list of fields and a stop token. For example, “What is Mira’s friend’s mentor’s job?” can produce `read → friend → mentor → job → stop`. A new fact can produce `write → city → stop`. The other operations are correction and rejection. The planner never generates runnable code. Its outputs are restricted to a small instruction set.

[The wrapper](reasoner.mjs) handles names, pronoun substitution and one-turn repeats such as “What about Eva?”. It masks names, sources and candidate values before inference. Recall’s statement parser proposes a possible write. The model must agree on the operation and field before the app accepts it. The parser, model and checks all contribute to the scores. A question cannot directly commit a new fact. Asking about a disputed report can affect the conversation and source-check state. Selecting a resolution is an explicit user action. The wrapper checks link counts, rejects certain unsupported forms, and clears stale references on rejection. Token scores below 0.90 for a read or 0.97 for a write trigger a rephrase request. These are heuristic cutoffs, with no guarantee of correctness.

[Recall 4.3](https://github.com/f2i-com/neuralautomata.com/tree/c57bea91dcf0776e53fea4f335b22ff9cc0944d0/experiments/conversation) supplies the separate 19,026-parameter cellular model and the source, disagreement and correction logic. The portable modules are under `recall/`. A cell read determines the next person in a chain. Records can be changed without retraining. Replies are formatted from the retrieved values. The app supports up to eight named people, five fields per person, up to five reads and one short statement or question at a time. The fields are friend, mentor, city, job and preference. It cannot have a general conversation. It can misunderstand unfamiliar requests and give a confident answer from a different field. Inspect the numbered evidence before relying on it.

## Evidence

[The interactive viewer](study.html) lets you change the stage, filter by path length, examine individual steps, or find the missed questions. It displays recorded results. The demo itself performs live inference.

| Test | Result |
| --- | --- |
| New phrasings outside both planners’ training and reserved prompts and the prior wording study | 34/37 exact with three requests to rephrase |
| Same filter, one to three reads within both apps’ scope | Earlier 3/19, new 16/19 |
| Same filter, four to five reads | 18/18 |
| Unsupported or ambiguous questions | 20/20 declined |
| Checks across 32 short conversations | Initially 180/184, then 184/184 after pronoun handling was fixed |
| Structured memory paths across 48 simulated groups | The adaptive grid, Recall 4.3, a compact persistent Transformer and a dictionary each matched all 2,880 |

The [language audit](evaluation/README.md) froze the test inputs before evaluating the app. Of 100 questions, 59 matched prompts used in training. The full 97/100 is a mixture of familiar and new phrases. The strict subset is small and uses familiar concepts. The three rephrases included “What is Bryn’s line of work?” The first run and subsequent changes are recorded in [initial.json](evaluation/initial.json) and [revisions.patch](model/revisions.patch). The model weights and decision thresholds were unchanged. The final wrapper also rejects ambiguous job writes and clears focus on errors. These two safeguards did not change the recorded audit scores.

The [storage experiment](benchmark/README.md) supplies typed field sequences so every reader receives the same task. A separately trained 140,633-parameter Transformer reads records under three different storage policies. After reopening at 120 writes, keeping the last 40 writes solved 225 of 480 paths. Retaining one current value per key solved 480. Starting empty solved none. The simple dictionary also solved all 480. This supports saving current facts, with no measured advantage for neural storage over an exact table here. These are different model sizes and runtimes. Accuracy, cost and memory figures belong to this task only. The two studies should be read separately.

The design takes inspiration from successive memory reads in [End-To-End Memory Networks](https://arxiv.org/abs/1503.08895), learned tool selection in [Toolformer](https://arxiv.org/abs/2302.04761) and the separation of knowledge updates and abstention in [LongMemEval](https://arxiv.org/abs/2410.10813). This project uses its own supervised synthetic data and tests. It makes no claim to reproduce those papers’ benchmarks.

## Reproducing the experiment

The recorded run used Node 24, Python 3.11 and PyTorch 2.11 with CUDA. For the app, language checks, saved benchmark consistency and viewer, use the following from the extracted folder. PyTorch is only needed to retrain or rerun the conventional Transformer.

```sh
npm test
npm ci --ignore-scripts --no-audit --no-fund
npm run kit
```

Use these commands in the extracted kit. The first command works with the included bundles before installing build tools. The last regenerates the JavaScript bundle, SoftN app, viewer and archive. To rerun the optional integration tests with Python Playwright and Chrome, build the [current website](https://github.com/f2i-com/neuralautomata.com) and serve it on port 4190, or supply its URL with the `--base` option. Run `python -B tools/browser.py --widths 1366 846 390 320` and `python -B tools/browser.py --capacity --widths 390`. The harness tests both ZIPP backends and the actual SoftN download, exposing its shadow root only for UI inspection. To include the standalone build, pass `--modes file WebAssembly JavaScript SoftN`. From a Git checkout first run `npm ci` and `npm run build` in this project folder to generate the local bundle.

[The synthetic generator](model/corpus.py) produced 47,439 training prompts and a separate 768-example development split. The decoder uses 64 channels, four attention heads, feed-forward width 128, 158 tokens and a 40-token context. Training optimises next-token cross entropy on output instructions only. AdamW runs for 4,800 updates with batches of 192 and peak learning rate 0.002. Class-stratified sampling keeps writes and rejections in each batch. The JavaScript decoder matched all 768 PyTorch sequences on the archived split, with a maximum token-score difference below 0.000001.

To retrain in a separate copy, use the following commands. They replace the exported weights, development predictions and app files. Different numerical kernels can change predictions and exact scores. The saved checks intentionally flag changed results. See [the separate baseline instructions](benchmark/README.md) to train the comparison reader and regenerate its 2,880 predictions.

```sh
python -B model/train.py --seed 4381
node model/evaluate.mjs
npm run build
npm test
```

[Apache 2.0](LICENSE.txt) · [Recall license](recall/LICENSE) · [Geist font license](geist-LICENSE.txt)
