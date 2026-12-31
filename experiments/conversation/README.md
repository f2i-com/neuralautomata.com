# Recall 4.1

[Zipp demo and results](https://neuralautomata.com/experiments/recall/) · [SoftN player](https://neuralautomata.com/softn/#recall) · [Earlier model](../discourse/README.md)

## What happens when two people disagree?

Choose **Try a disagreement** or send “Zoe says Ivy likes mint tea. Sam says Ivy likes apple pie. What does Ivy like?” Recall shows **Disputed** and asks which answer to keep.

1. Say “I’m not sure”. The answer stays open. Reload the page and choose **Review open questions**.
2. Pick **apple pie** or type “the second one” while the choices are visible. Ask “What does Ivy like?” to check the answer.
3. Send “Zoe says Ivy likes mint tea.” Ask again. The later report leaves the confirmed answer in place.
4. Send “Actually, Ivy likes pears.” Reload and ask “Tell me about Ivy.” The profile should now say pears.

The [dialogue rules](dialogue.mjs) also accept the value alone or a unique speaker’s name, as in “Sam is right”. A plain conflicting statement can open a question. An explicit correction, a direct self-report or the **Confirm** button replaces the answer for that person and topic. If neither option fits, give the full corrected fact. A third report cannot displace either of the two open choices.

Version 4.1 keeps the Recall 4 weights. It shares the [Contradiction lab’s rule for comparing claims](../recall-labs/contradiction-policy.mjs). The network decodes the two values. Hand-written rules identify the speakers, ask for clarification and protect a confirmed answer from later third-party reports. The player has no way to verify who is right or learn a speaker’s credibility.

In [256 scripted dialogues](clarification.md), Recall asked about all 512 disagreements and raised no conflicts on 768 first reports and agreements. All 512 supplied answers survived a reload and later reports. After 50% scattered erasure and repair, 500 answers were correct and 12 were unavailable. The [base model comparison](#rerun-results) below measures token prediction. The Transformer and GRU did not run this clarification protocol.

## Changing one detail

Can an update change one detail without overwriting the rest of a person's profile? Try the following one message at a time.

1. Mira lives in Hobart and works as a nurse. Her dog is called Pip.
2. Niko lives in Darwin.
3. Where does Mira live?
4. What about Niko?
5. Mira moved to Perth.
6. What does she do for work?
7. Tell me about Mira.

Check that Mira's profile mentions Perth, nurse and Pip. Asking for Niko's job should produce Unknown. You can also try “I live in Sydney and work as a chef”, “My favourite book is Dune” and “What do you remember about me?”

## Scope and storage

[The grammar](lexicon.mjs) recognises positive statements, corrections, first-person forms, omitted subjects, pronouns and short follow-ups. The [speaker parser](attribution.mjs) recognises forms such as “Zoe says that Ivy lives in Perth” and “According to Sam, Ivy lives in Hobart”. The interface accepts one final question and up to twelve clauses in a message of 480 characters. For a new topic, use a sentence like “Mira's star sign is Aries.” Likes, favourite food and favourite colour are separate topics. Use current facts without date qualifiers. The system cannot reliably infer past states, negation, arbitrary relationships or unrestricted dialogue. Some unsupported text may still fit a recognised pattern.

There are three independent spelling lists, with eight people, eight shared topics including the default preference, and 64 distinct values. “I” uses the You slot. Old spellings occupy slots until Clear memory. A new spelling can be four words and 48 characters for a person or topic and six words and 64 characters for a value. Questions never permanently allocate a topic. The lists keep labels, with no links between them. Readable labels, memory cells, damage and counters stay in this browser or player where storage works. Use fictional data. Clear memory removes the current version's data. New visit and reload clear the short context and recent replies.

The [claim records](claims.mjs) store the person and topic indices, source labels and confirmation flag for each memory address. A speaker label alone uses no person slot. A disputed address holds one extra block of five cells, each with 48 float32 numbers (960 bytes per dispute before metadata and serialization). Both candidates share the same damage mask. The player decodes each candidate from its cells. The records contain no answer strings or value indices. Saved data includes unresolved pairs and confirmed corrections. Reload clears the active prompt, so reopen a question before giving a short answer.

The [dialogue code](dialogue.mjs) handles greetings and wraps the predicted values in sentence templates. Profile asks a separate question for every allocated topic and skips unknowns. The parser asks for a name when a pronoun is unclear. It carries forward the topic for “What about Niko?” and uses a reference token in place of the name for “And her job?” Repeated pronouns retain the last explicit neural focus in the [player](turns.mjs). A question works on a copy of the cells. A new explicit mention can still update focus.

## Model and training

[Recall 4](conversation.py) predicts the next token from 141 possibilities. Each alias is a single token. Names use IDs 12–19. Values use 20–31 and 88–139. ID 79 refers to the person in focus, 80–87 identify topics and 140 means Unknown. A statement encodes a person, topic, value and full stop. A question has two introductory tokens, a person, topic and question mark. Older streams without topic markers default to the first topic.

* A 48-number focus vector accumulates word embeddings with a learned sigmoid gate per token. The reference token uses the previous vector. Gate logits start at +4 for names and −4 elsewhere.
* Two shared local steps propagate context. Two weighted averages gather key and value evidence, skipping topic markers. A topic marker selects a row of a learned 8 × 8 matrix, initially nine times the identity. We initialise the eight person routes with name embeddings.
* Person gates and topic probabilities form an outer product. A full stop writes to the first of five cells on each of 64 routes. Each token shifts the four older rows. At a question mark a weighted read from the last row contributes to the logits. The topic convention, punctuation rules, initial routing and storage layout are designed priors.
* The one-topic control uses the same shapes and parameter count but always selects topic zero. The Transformer has two causal layers, rotary positions, width 24, two heads and feed-forward width 78. The GRU uses 33-dimensional embeddings and 39 hidden units.

[Training](fit.py) used the same streams for each model within each of three seeds, 71, 83 and 97. Each run trained for 2,400 batches of 96 stories with AdamW, a peak learning rate of 0.004, 60 warmup steps, cosine decay and gradient clipping at one. The objective adds final-answer cross entropy to mean next-token cross entropy. We keep final checkpoints. Each batch has a 20% chance of using the earlier Recall 3 generator. Other batches have four people and two to four topics. Topic and value assignments vary independently. Each story omits one pair, then changes two known values. The generator presents a different true detail about a person before correcting their target field.

## Rerun results

[Evaluation](evaluate_topics.py) retains all 22 earlier conditions and adds four groups with five probes each. Within a group the five questions share 512 histories for each checkpoint. Earlier tests are replayed as raw token streams. New tests use the canonical format. Each model selects from the entire vocabulary before seeing the answer. We compare prefix scores against full causal logits and check streaming parity on cost examples.

| Model | Parameters | Direct | Pronouns | 64 extra statements | Six topics |
| --- | ---: | ---: | ---: | ---: | ---: |
| Recall 4 | 19,026 | 100% | 100% | 99.95% | 100% |
| Transformer | 18,984 | 13.35% | 11.60% | 0.46% | 4.10% |
| GRU | 19,029 | 0.96% | 0.73% | 0.03% | 0.86% |
| One topic | 19,026 | 53.39% | 48.80% | 1.86% | 50.75% |

Each percentage pools four known questions across three training seeds. The same stories recur across seeds. Two probes ask about changed values, one asks about an unaffected detail for the first person and one about another person on the same topic. The fifth question has no stored answer and is scored separately. Direct probes name the person. Pronoun probes use reference tokens for corrections and end with an unanswered named question followed by a pronoun question. The delay precedes both questions. Six topics exceed the training range. [All 504 measurements](measurements.csv) include accuracy, full-sequence perplexity, abstentions and last-question-only accuracy.

With 64 extra statements the cellular model got 6,141 of 6,144 known answers right. All three misses concerned an unchanged detail of the first edited person. All 1,536 missing answers returned Unknown. The tiny Transformer and GRU frequently abstained even when an answer existed. They predicted Unknown on 85.56% and 97.23% of those known probes respectively. A [plain dictionary](lookup.py) with explicit person and topic keys answered [10,240 of 10,240](lookup.csv) canonical probes correctly. It runs only as a reference outside the players. The task is highly structured and the architectures have different inductive biases. These results cannot establish general conversational ability.

**Regression.** On the older raw `follow_write_64` test Recall 4 reached 90.17%, down from 99.28% for Recall 3. Both the vocabulary and training mixture changed along with the memory architecture. All three earlier versions remain available in the demo.

[Costs](costs.csv) use a single CPU thread and five warm passes per training seed and example. On the 331-token delayed correction, retained tensor storage was 62,440 bytes for Recall 4, 127,104 for the Transformer and 156 for the GRU. The mean of the three seed medians was 0.232, 0.310 and 0.044 ms per token respectively. Peak tensor storage counts live operator-boundary tensors. It excludes input, fixed model tensors, hidden workspaces, allocator costs, spelling tables and the UI. These base model measurements exclude the clarification rules, extra reads and storage for disputed values.

## Protecting a correction

The [original damage tests](damage.py) cleared short context and erased half the 320 cells at random. Full repair raised accuracy on the earlier edit from 47.66% to 96.09%. It left the latest edit at 53.91%. Only the top cell carried the correction, so its neighbours could restore an old answer. The original adaptive policy could also stop at a confident Unknown. See [180 results without the guard](robustness.csv).

The [player guard](../discourse/protect.mjs) runs four quiet steps after the final write in a message. Each step holds the top row fixed and simultaneously copies rows 0–3 into rows 1–4 in columns with a valid, current top cell. No extra words enter the model. Repair accepts only neighbours with the current revision. If the strongest read column has no surviving current copy, the guard reports **Unavailable**. **Unknown** is a model prediction for missing information.

[The replay](quiet.py) used the same 512 stories and masks for seeds 71, 83 and 97. It varied the quiet steps before erasure, then ran the original four-round repair and asked about the latest correction by name with blank context. Each row counts 1,536 raw predictions after 50% scattered damage.

| Quiet steps | Latest | Previous value | Other |
| ---: | ---: | ---: | ---: |
| 0 | 828 (53.91%) | 666 | 42 |
| 1 | 1,212 (78.91%) | 282 | 42 |
| 2 | 1,377 (89.65%) | 117 | 42 |
| 3 | 1,458 (94.92%) | 36 | 42 |
| 4 | 1,494 (97.27%) | 0 | 42 |

At step four, all surviving copies in a column have the same revision. The replay withholds a prediction if the selected column lost all five cells. Coverage is the share of questions answered. Accuracy among answers divides correct answers by that smaller count. The guard withheld 42 predictions and answered 1,494 of 1,494 correctly. Erasing half the columns instead gave 747 answers, all correct, with just 48.63% coverage. With every column erased, coverage is zero and accuracy among answers is undefined.

The [69 summaries](quiet.csv) and [35,328 individual trials](quiet-trials.csv) include both damage patterns at five loss levels for steps zero and four. Episode and bank IDs start at zero. The mask seed is the episode ID plus one. Donors count surviving cells in the selected column before repair, including older copies. The remaining holes count covers every column. The raw score is the predicted token's softmax probability.

The player assumes revision records survive. It adds 64 current revision numbers and 320 copy revision numbers at four bytes each, plus 320 one-byte validity flags. That totals 1,856 bytes of arrays plus a quiet step counter, alongside the existing 320-byte damage mask. The CPU results above exclude this storage and the time spent on quiet steps and guard checks. This test covers one damage event after a completed edit.

## Conversations and reproduction

To check the 4.1 player, run these commands with Node.js 24 from the repository root or the extracted [Recall kit](https://neuralautomata.com/downloads/recall.zip). The first two scripts test attribution and clarification. The last one reruns the [dialogue study](clarification.md) and checks both saved CSVs.

```sh
node experiments/conversation/attribution-test.mjs
node experiments/conversation/clarification-test.mjs
node experiments/conversation/clarify-probe.mjs
```

For the browser checks, use the full repository with Chrome and Python Playwright installed. Run `npm run build` and `npm start`, then run [`python tools/clarification-check.py`](../../tools/clarification-check.py) in a second terminal. Append a base URL to check another deployment. The script exercises the controls, typed replies, multiple open questions, profiles, saved corrections and clearing memory in both Zipp backends and SoftN on desktop and mobile layouts.

The [portable probe](probe.mjs) exercises the parser and seed 71 network in 576 scripted conversations with 55 request forms and 14 correction forms after label substitution. There were 192 first-person targets. Four people, four fields, rotating assignments, statement order and joined or separate clauses test 5,184 questions including 576 unknowns. All answers matched. Before each corrected read, erasing the cells produced Unknown in every case. Switching only the query topic token returned the alternate value every time. The [counts](probes.csv) come from the run without the guard. The protected run checks agreement with those counts.

Run the base benchmark in the repository or extracted kit with all four Recall folders and Zipp together. See [protocol.json](protocol.json) for versions. The archive contains all 12 numeric checkpoints. To train again run `python -B experiments/conversation/fit.py --out trained` and replace `runs` with `trained` below.

```sh
python -m pip install numpy==2.4.3 torch==2.11.0
python -B experiments/conversation/checkpoints.py --restore runs
python -B experiments/conversation/evaluate_topics.py --runs runs --out replay
python -B experiments/conversation/damage.py --runs runs --out replay
python -B experiments/conversation/quiet.py --runs runs --out replay
python -B experiments/conversation/lookup.py --out replay
python -B experiments/conversation/export.py --runs runs --out replay
node experiments/conversation/test.mjs
node experiments/conversation/lexicon-test.mjs
node experiments/conversation/probe.mjs
node experiments/conversation/probe.mjs --protected
```

The evaluator uses CUDA when available and also accepts `--device cpu`. Timings and rounding may vary. Node.js 24 verifies 204 token traces from PyTorch on Zipp WebAssembly, Zipp CPU JavaScript and portable JavaScript. The checks cover missing facts, every route filled, a single correction and pronoun focus.

Related work includes [Recurrent Entity Networks](https://arxiv.org/abs/1612.03969), [LongMemEval](https://arxiv.org/abs/2410.10813) and [LoCoMo](https://arxiv.org/abs/2402.17753). All results here come from our own synthetic stories and scripted inputs.
