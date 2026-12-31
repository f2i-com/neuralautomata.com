# Recall 4.3

[Zipp demo and results](https://neuralautomata.com/experiments/recall/) · [SoftN player](https://neuralautomata.com/softn/#recall) · [Earlier model](../discourse/README.md)

## What happens when the reliable speaker changes?

Zoe and Sam disagree about what their friends like. Start with an empty memory in either player. First, teach Recall that Sam is usually right. Then see how much evidence it takes to change the lead.

1. Choose **Try a disagreement**. Zoe says Ivy likes mint tea. Sam says Ivy likes apple pie. Pick **apple pie · Sam** or type “Sam is right”.
2. Use **Next disagreement** to pick Sam for Lena and again for Nora. Under **Source scores**, Sam now has three matches from three checks on preferences and a score of 75/100.
3. Choose **Next disagreement** for Jude. Recall suggests Sam’s apple pie. Correct this tentative answer by picking **mint tea · Zoe**. Look for **1 of 3 for Zoe**.
4. Choose **Next disagreement** for Luca and then Hazel, picking Zoe both times. Look for **Lead changed**. Each speaker has three matches from six checks, but Zoe now scores 75/100 because she matched the three most recent checks.
5. On the next disagreement, Recall suggests Zoe’s mint tea for Bea. Choose **Leave unconfirmed** and reload. Ask “What does Ivy like?” and “What does Jude like?” Ivy’s confirmed answer is still apple pie and Jude’s is mint tea. Use **Review open questions** to return to Bea.

While a question is open, the [dialogue rules](dialogue.mjs) also accept the value alone, “the second one” or a unique speaker’s name. Say “I’m not sure” to decide later. If neither speaker is right, try “Actually, Bea likes pears.” An explicit correction, a direct self-report or the **Confirm** button replaces the answer for that person and topic. A third report cannot displace either open choice.

Use the schedule button to compare two approaches. With **Early checks**, Recall asks again after one unconfirmed suggestion for the same pair and topic. With **Fewer checks**, it allows two before asking. To see the difference, move on to the next disagreement without grading a tentative answer. Both schedules can ask sooner if the evidence is weak.

## How source scores work

The Recall 4 network decodes both values from cells. Its weights stay fixed. Recall 4.1 introduced the [Contradiction lab’s comparison rule](../recall-labs/contradiction-policy.mjs) and protected confirmed answers from later third-party reports. Version 4.2 added scores based on your feedback. Version 4.3 uses a [change detector](trust.mjs) to decide when to restart those scores. Recall cannot verify a report independently.

* **Feedback.** Resolving two different, readable reports from distinct named speakers gives each speaker one check on that topic. Matching the chosen value earns a hit. Supplying a different value gives both a miss. Leaving a question open adds no hit or miss. Recall never treats its own suggestion as feedback.
* **Scores.** Each speaker starts at 50/100 for each topic. Multiply previous hits and checks by 0.65 before adding the latest result. The score is `(1 + weighted hits) / (2 + weighted checks)`, displayed out of 100. The match counts beside it are unweighted. A score summarises your feedback and cannot tell you the probability that the next answer is true.
* **When to suggest.** Both speakers need at least three checks on the topic. The leader must be ahead by at least 30 points and meet a threshold that starts at 68 and can rise to 82 when recent leaders fail checks.
* **When to change the lead.** After the first check favouring the other speaker, Recall keeps track of the original leader and asks for more evidence. Three consecutive checks favouring the challenger restart both speakers’ scores for this topic from those three results and clear the pair’s error penalty. The match counts still include earlier checks. Confirmed facts stay intact. Reopening a tentative answer from a different leader prompts a fresh question.
* **What breaks a run.** A check favouring the previous leader or neither speaker ends the run. Checking either speaker against a third source on this topic interrupts it too. Checks on other topics stay separate. Feedback counts in the order you give it, so resolving an old disagreement today can affect the current lead.

## What the tests found

### How soon do correct suggestions return?

The [change detection study](change.md) ran each policy on the same 1,422 disagreements in 72 scripted sessions. It included 36 sudden switches, some followed by another switch just seven decisions later. Recovery means the first correct tentative suggestion after a switch. Step one is the first disagreement after the change. The mean includes only cases that recovered before the next switch or the end of the session.

| Policy | Replies requested | Wrong suggestions / offered | Switches recovered | Mean step to recovery |
| --- | ---: | ---: | ---: | ---: |
| 4.2, two suggestions (Legacy) | 774 | 74 / 648 | 27 / 36 | 6.00 |
| One suggestion, no detector (Frequent) | 956 | 35 / 466 | 36 / 36 | 6.17 |
| 4.3 Fewer checks (Balanced) | 719 | 76 / 703 | 36 / 36 | 4.83 |
| 4.3 Early checks (Early) | 911 | 39 / 511 | 36 / 36 | 4.42 |

Both 4.3 schedules needed three replies before the first correct suggestion in every switch window. Early checks asked 192 more questions than Fewer checks across the full test and made 37 fewer mistakes. Checking after every suggestion without a detector gave the fewest wrong suggestions overall. That policy also requested the most replies.

### Replaying the 4.2 tests

The [original study](trust.md) and the [Early checks replay](early-trust.csv) each covered 3,072 disagreements in 96 sessions. Early checks requested 2,279 replies, up from 2,033. It made **77 wrong suggestions out of 793** (9.71%), down from **175 out of 1,039** (16.84%) in 4.2. Both runs read back every requested correction correctly. The next decision after a midway reload matched uninterrupted play in all 96 sessions. The [individual decisions](early-trust-trials.csv) separate guesses from answers supplied by the simulated user.

In a separate test across 32 topic histories, the first correct suggestion after a switch returned at steps 5–8 in [4.2](trust-recovery.csv) and steps 4–5 with [Early checks](early-trust-recovery.csv). Over 512 decisions after the switch, Early checks made eight stale suggestions and requested 288 replies. The earlier rule made 24 stale suggestions and requested 248 replies.

### Can random mistakes trigger a switch?

Yes. The 72-session study recorded no false alarms, but a [longer simulation of the decision rule alone](change-noise.md) found them even when one speaker had a fixed 85% chance of being right. Over 48 disagreements per session, Recall signalled a change at least once in **24 of 256 sessions with Early checks** and **17 of 256 with Fewer checks**. The speakers’ underlying chances stayed constant.

These tests use scripted reports and a simulated user who always answers accurately when asked. Suggestions receive no feedback. A change of lead shows which speaker matched recent checks. It cannot establish a real person’s trustworthiness.

In the earlier [4.1 clarification study](clarification.md), Recall asked about all 512 disagreements in 256 scripted dialogues and raised no conflicts on 768 first reports and agreements. All 512 supplied answers survived a reload and later reports. After 50% scattered erasure and repair, 500 answers were correct and 12 were unavailable. The [base model comparison](#rerun-results) below measures token prediction. The Transformer and GRU did not run the dialogue studies.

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

There are three independent spelling lists, with eight people, eight shared topics including the default preference, and 64 distinct values. “I” uses the You slot. Old spellings occupy slots until the group or memory is cleared. A new spelling can be four words and 48 characters for a person or topic and six words and 64 characters for a value. Questions never permanently allocate a topic. The lists keep labels, with no links between them.

Where local storage works, the browser or player saves readable labels, memory cells, damage, counters and source history. Use fictional data. A speaker’s name identifies them across groups, so two speakers with the same name share a record.

Each source event records two speaker labels, a topic and an outcome (first, second, neither or a suggestion). The score history contains no answer values. Each check removes earlier suggestion markers for that pair and topic, then keeps up to 128 recent events. Further suggestions can add markers up to a total of 256 events before Recall must ask for feedback. A suggestion alone never displaces a check.

* **Reset scores** clears the source history and keeps facts and open questions.
* **Next group · keep scores** appears when all eight person slots are in use and you have source scores. Confirming it clears the current people, facts and open questions while retaining source history.
* **Clear memory** removes all data for the current version, including scores. **New visit** and reload clear short context and recent replies.

The [claim records](claims.mjs) store the person and topic indices, source labels and confirmation flag for each memory address. They also track the speaker behind an open suggestion so Recall can ask again if the lead changes. A speaker label alone uses no person slot. A disputed address holds one extra block of five cells, each with 48 float32 numbers (960 bytes per dispute before metadata and serialization). Both candidates share the same damage mask. The player decodes each candidate from its cells. The records contain no answer strings or value indices. Saved data includes the check schedule, unresolved pairs and confirmed corrections. Reload clears the active prompt, so reopen a question before giving a short answer.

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

[Costs](costs.csv) use a single CPU thread and five warm passes per training seed and example. On the 331-token delayed correction, retained tensor storage was 62,440 bytes for Recall 4, 127,104 for the Transformer and 156 for the GRU. The mean of the three seed medians was 0.225, 0.271 and 0.044 ms per token respectively. Peak tensor storage counts live operator-boundary tensors. It excludes input, fixed model tensors, hidden workspaces, allocator costs, spelling tables and the UI. These base model measurements exclude the clarification rules, change detector, source scores, extra reads and storage for disputed values.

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

Run the 4.3 checks with Node.js 24 from the repository root or the extracted [Recall kit](https://neuralautomata.com/downloads/recall.zip). These commands test the change detector, compare the four policies in the [switch study](change.md), check [false alarms](change-noise.md) and replay both earlier tests with Early checks.

```sh
node experiments/conversation/change-test.mjs
node experiments/conversation/change-probe.mjs
node experiments/conversation/change-noise.mjs
node experiments/conversation/trust-probe.mjs --early
node experiments/conversation/trust-recovery.mjs --early
```

Omit `--early` to reproduce the [4.2 results](trust.md) with the original two-suggestion rule and no change detector.

```sh
node experiments/conversation/trust-test.mjs
node experiments/conversation/trust-probe.mjs
node experiments/conversation/trust-recovery.mjs
```

The 4.1 checks cover attribution, clarification and both saved CSVs from the [earlier dialogue study](clarification.md).

```sh
node experiments/conversation/attribution-test.mjs
node experiments/conversation/clarification-test.mjs
node experiments/conversation/clarify-probe.mjs
```

For browser checks, use the full repository with Chrome and Python Playwright installed. Run `npm run build` and `npm start`, then run the [change detection check](../../tools/change-check.py) and the [source score check](../../tools/trust-check.py) in a second terminal. The latter includes the [4.1 clarification check](../../tools/clarification-check.py). These checks cover both Zipp backends and SoftN on desktop and mobile layouts. Append a base URL to check another build.

```sh
python tools/change-check.py
python tools/trust-check.py
```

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
