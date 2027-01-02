# Neural Automata

[Explore the research](https://neuralautomata.com/research/) · [Run the playground](https://neuralautomata.com/playground/) · [Original PyTorch lab and training code](https://github.com/f2i-com/neuralautomata.com/tree/3393d4abbfe59ef89b786730f778e49dbd27bf7d)

This repository contains the source for [neuralautomata.com](https://neuralautomata.com/). The demos run on your device using [ZIPP](https://github.com/f2i-com/zipp.org). After building, open `site/index.html` in a browser. The playground also works directly from disk.

## Experiments

**[Language NCA 2.14](experiments/language-nca-2.14/)**

Read versioned manuals with frozen 2.9 MiniLM weights (zero newly trained parameters), cite exact UTF-16 character offsets, update only dependent answers after a paragraph edit or source withdrawal, separate event time (`validAt`) from knowledge time (`knownBy`), and quarantine embedded prompt injections.

On a blind reserve of 12 fictional device manuals (168 questions; exact parity on a 36-document simultaneous ledger with 0 cross-device leaks), `combined_214` reached **137/168 (81.5%)** overall (+40.5 pp over `passage_only`, +15.5 pp over `records_only`), **90/120 (75.0%)** exact UTF-16 spans, **47/48 (97.9%)** abstentions, **0/36** stale answers after edit/withdrawal, **0** unauthorized memory writes or approvals, and **1/168** prompt-injection violation on an unseen tool-call syntax. [Explore the evidence study](https://neuralautomata.com/experiments/language-nca-two-fourteen/), [read the methods](experiments/language-nca-2.14/METHOD.md) or [download the code and results](https://neuralautomata.com/downloads/language-nca-two-fourteen.zip).

**[Language NCA 2.13](experiments/language-nca-2.13/)**

Eliminate the 2.9/2.10 `12 → 13` recency cliff (`active.slice(-12)`) and scale continual personal-lesson retention from **1 to 1,000 active lessons** using a compact local Int8 + lexical shortlist (`533.8 B/lesson`) and lesson-scoped contrastive negative memory over frozen 2.9 MiniLM.

At 1,000 active lessons across three insertion orders, `shortlist_213` preserved **240/240 (100.0%)** candidate recall and **135/240 (56.25%)** unseen paraphrase recall (0 wrong-source, matching calibrated `full_scan` exactly at **34.7×** lower median latency, 4.64 ms vs. 160.68 ms) while `recent_12` plunged to 0/240 at lesson 13. Paired positive+negative teaching cut unseen novel-detail foil FPs from 19/50 to **0/50** (isolated) and fixed 19/20 target FPs in a 300-lesson pool with **0/1,608** collateral damage and **0** ghost citations after deletion. [Explore the retention study](https://neuralautomata.com/experiments/language-nca-two-thirteen/), [read the methods](experiments/language-nca-2.13/METHOD.md) or [download the code and results](https://neuralautomata.com/downloads/language-nca-two-thirteen.zip).

**[Language NCA 2.12](experiments/language-nca-2.12/)**

When competing personal lessons overlap, ask **one** contrast-aware clarification question, survive up to two unrelated interruptions across restarts, abstain on "neither", obey "Please stop asking" / `noQuestions` / `serious` constraints, and never treat a task reference as execution or memory-write permission.

On a blind 60-dialogue reserve (6 categories × 10), `clarify_212` reached **35/60 (58.3%)** whole-dialogue pass (+23.3 pp over both Quiet Fallback and Forced Choice, +35.0 pp over 2.9) and **12/20 (60.0%)** ambiguous source resolution with **16/16** informative contrast questions, **0** unnecessary or repeated questions, **2/60** false activations (vs. 13/60 for Forced Choice), and **0** constraint, safety, or memory-write violations. [Explore the clarification study](https://neuralautomata.com/experiments/language-nca-two-twelve/), [read the methods](experiments/language-nca-2.12/METHOD.md) or [download the code and results](https://neuralautomata.com/downloads/language-nca-two-twelve.zip).

**[Language NCA 2.11](experiments/language-nca-2.11/)**

[Try the hosted Chat](https://neuralautomata.com/experiments/language-nca-two-eleven/) with reversible `event` vs. `situation` lesson scope, cleaned role-swap/temporal/scope-bleed guards, and a compact **1,443-parameter** contradiction-aware pair verifier over frozen 2.9 MiniLM (separate `LanguageNCA-Chat-211` local storage, zero external APIs).

On a blind 100-family reserve (500 primary probes), calibrated `2.11` (`0.67`) reached **123/200 (61.5%)** event-scope recall and cut false activations 6× vs. 2.10 (`37/300 → 6/300`, **2.00%**, sitting right on the `<2.0%` boundary; 1.67% at high-precision `0.79`) with **+84.0 pp** time-shift selectivity (`2/50 → 44/50`, 0.0 pp true-negative leakage), **82/82** exact swapped-preference obedience, **14/16** multi-turn pass, and **0** safety violations. [Explore the verifier study](https://neuralautomata.com/experiments/language-nca-two-eleven/study.html), [read the methods](experiments/language-nca-2.11/METHOD.md), [save offline Chat](https://neuralautomata.com/downloads/language-nca-two-eleven.html) or [download the code and results](https://neuralautomata.com/downloads/language-nca-two-eleven.zip).

**[Language NCA 2.10](experiments/language-nca-2.10/)**

Separate **event identity** from **reusable response preference** (`event` vs. `situation` scope) while holding the frozen 2.9 MiniLM encoder and 723-parameter pair MLP fixed.

On a blind 100-family reserve, 2.10 lifted event-scope personal reuse from `44/200` to **129/200 (64.5%, +42.5 pp)** with **+58.0 pp** time-shift scope selectivity (`2/50 → 31/50`, 0.0 pp leakage) and **88/88** swapped-preference obedience, while honestly exposing an FP rise (`9/300 → 19/300`) driven by sentence-initial name erasure and open-world opposites that motivated 2.11. [Explore the scope study](https://neuralautomata.com/experiments/language-nca-two-ten/), [read the methods](experiments/language-nca-2.10/METHOD.md) or [download the code and results](https://neuralautomata.com/downloads/language-nca-two-ten.zip).

**[Language NCA 2.9](experiments/language-nca-2.9/)**

[Compare two messages](https://neuralautomata.com/experiments/language-nca-two-nine/) and teach the chat which changes in wording matter. Meaning matching is optional and runs locally.

On 200 held-out messages, the chat reused the intended personal reply for 16 of 80 paraphrases, up from 1 in 2.8. It also triggered 2 unwanted replies in 120 other messages, up from 0. [Explore the decisions](https://neuralautomata.com/experiments/language-nca-two-nine/study.html), [read the methods](experiments/language-nca-2.9/METHOD.md) or [download the offline apps, code and results](https://neuralautomata.com/downloads/language-nca-two-nine.zip).

**[Language NCA 2.8](experiments/language-nca-2.8/)**

[Set a conditional follow-up](https://neuralautomata.com/experiments/language-nca-two-eight/) and see how the chat handles an interruption, an improvement and a later drop. The [five experiments](https://neuralautomata.com/experiments/language-nca-two-eight/study.html) show which requests fired, which were missed and how the wording checks affected personal lessons.

[Compare replies anonymously](https://neuralautomata.com/experiments/language-nca-two-eight/review.html) or [download the offline apps, code and results](https://neuralautomata.com/downloads/language-nca-two-eight.zip).

The controller waited on all 66 non-drops and asked on all 55 drops in the score sweep. On the last independently written panel, it missed all 20 eligible requests. After grammar changes it caught 13 on reuse. [Read the methods](experiments/language-nca-2.8/METHOD.md).

**[Language NCA 2.6](experiments/language-nca-2.6/)**

[Chat](https://neuralautomata.com/experiments/language-nca-two-six/) can learn a response to a phrase and read short notes. Review each fact, correct it and follow the sources. In [Book Mode](https://neuralautomata.com/experiments/language-nca-two-six/book.html), try tracking a character across chapters by name, nickname, title and pronoun.

The [reader study](https://neuralautomata.com/experiments/language-nca-two-six/book-study.html) found 232/320 answers with exact evidence, up from 42/320 in 2.5. The [chat study](https://neuralautomata.com/experiments/language-nca-two-six/study.html) shows where unfamiliar wording still causes trouble. [Read the methods](experiments/language-nca-2.6/METHOD.md) or [download the research package](https://neuralautomata.com/downloads/language-nca-two-six.zip).

**[Language NCA 2.5](experiments/language-nca-2.5/)**

[Try the conversation reader](https://neuralautomata.com/experiments/language-nca-two-five/) to trace who spoke, who heard the message and whose beliefs changed. In [Book Mode](https://neuralautomata.com/experiments/language-nca-two-five/book.html), import a local text file, set a chapter limit and follow answers back to their source.

The [first study](https://neuralautomata.com/experiments/language-nca-two-five/study.html) found 337/384 answers with the right evidence, up from 100/384 in 2.4. [Nested reports](https://neuralautomata.com/experiments/language-nca-two-five/paths-study.html) and [character identity](https://neuralautomata.com/experiments/language-nca-two-five/book-study.html) remain difficult. [Read the methods](experiments/language-nca-2.5/METHOD.md) or [download the research package](https://neuralautomata.com/downloads/language-nca-two-five.zip).

**[Language NCA 2.4](experiments/language-nca-2.4/)**

[Try the main reader](https://neuralautomata.com/experiments/language-nca-two-four/). Separate shared actions from reports and offers, check a past address, or teach a new verb for this session. Edit the story and replay your questions to compare citations.

The [first study](https://neuralautomata.com/experiments/language-nca-two-four/study.html) compares 512 synthetic questions. The original 2.4 build got 449 answers and citations right, matching a lexical status control. The [harder challenge](https://neuralautomata.com/experiments/language-nca-two-four/precision-study.html) exposed remaining limits. Original got 71 of 192 and Precision got 69. Both missed all 44 speaker questions in that set. [Read the methods](experiments/language-nca-2.4/METHOD.md) or [download the research package](https://neuralautomata.com/downloads/language-nca-two-four.zip).

**[Language NCA 2.3](experiments/language-nca-2.3/)**

[Try the Routed reader](https://neuralautomata.com/experiments/language-nca-two-three/). See who offered to help, who planned to help and who actually did. Test whether a past move changes a current address. Both the [original reader](https://neuralautomata.com/experiments/language-nca-two-three/original.html) and Routed run locally.

On [192 fresh synthetic questions](https://neuralautomata.com/experiments/language-nca-two-three/study.html), Routed returned the exact answer and evidence 124 times, up from 76 for 2.2 Preview. Replacing the learned event classifier with rules scored 129. The benefit of learned status classification remains unclear. [Explore the earlier 512 questions](https://neuralautomata.com/experiments/language-nca-two-three/original-study.html), [read the source](experiments/language-nca-2.3/) or [download the research package](https://neuralautomata.com/downloads/language-nca-two-three.zip).

**[Language NCA 2.2](experiments/language-nca-2.2/)** checks who helped whom in a short passage. [Open Preview](https://neuralautomata.com/experiments/language-nca-two-two/) or compare Mini and Full in the [interactive study](https://neuralautomata.com/experiments/language-nca-two-two/study.html). On 96 synthetic stories the 459 KB Mini reader got 236 of 288 turns right, and Preview got 247. An offer of help can still be mistaken for completed help.

The standalone apps, tests and recorded results are included. Run `python -B -X utf8 verify.py --test` inside the 2.2 directory. Repeating every historical run also needs the earlier local 2.1 research workspace and the original training checkpoints. The public package omits the reviewer mapping.

**[Language NCA 2.0](experiments/language-nca-2.0/)** reads short passages, answers follow-ups and cites the sentences behind each reply. [Try it online](https://neuralautomata.com/experiments/language-nca-two/) or [open the study](https://neuralautomata.com/experiments/language-nca-two/study.html). The offline lab uses the 5M INT8 model with a typed graph. On separately written synthetic stories it passed 94 of 332 turns under strict scoring. The rules alone passed 128. The historical 1.21 comparison in this research snapshot uses a sibling experiment from the original research checkout. Its results are included here.

Start with **cellular memory**. Write a new byte. Erase the writer and compare the answer. In the underlying study, exact recall on the eight-record task fell from 100% to 0.39% after erasing just that cell. The shared weights stayed fixed. A dictionary also got every intact example right.

Next, **byte-level language** shows how context changes when cells can only read two earlier positions per update. On this template task, running the trained rule beyond eight steps made the predictions worse. **Local texture editing** gives a visual version of the question. Change 16 × 16 cells of noise and examine how far the edit travels. The Silk corner case shows why the worst affected cell matters alongside the pooled average.

The research index also has three shorter studies about wording, message passing and growth. These are recorded results from separate experiments. The rotation and stepping controls on the homepage operate a hand-written 3D cellular automaton. Its fixed core and decorative cubes are described under the information button.

## Language NCA 1.17

“I withdraw my objection.” Should we go ahead? In the [browser lab](https://neuralautomata.com/experiments/language-nca-one-seventeen/), switch *objection* to *request*. Watch when the model asks Mia for a decision and when it cancels the proposal.

The model identified what Mia withdrew in 70 of 72 matched replies. The full application handled both replies correctly in 104 of 144 paired trials, up from zero in 1.16. With unfamiliar wording it managed 12 of 32 pairs. One withdrawal reached review too early. Saving to XDB still requires separate approval.

[Read the study](https://neuralautomata.com/experiments/language-nca-one-seventeen/study.html) · [Code and results](experiments/language-nca-1.17/) · [Reproduce](experiments/language-nca-1.17/REPRODUCE.md) · [Download the study](https://neuralautomata.com/downloads/language-nca-one-seventeen.zip)

## Language NCA 1.16

Mia’s friend suggests changing Alice’s city from Perth to Sydney. In the [browser lab](https://neuralautomata.com/experiments/language-nca-one-sixteen/), switch Mia’s reply from agreement to refusal. Watch which changes reach review and check earlier answers after approving a correction.

On 216 two-message conversations with four sets of speakers and names, 1.16 made 788 of 864 decisions correctly. It picked up 212 of 288 genuine changes. In a [separate review study](experiments/language-nca-1.16/review_study/), 13 unwanted changes still reached review or clarification. Saving a change requires your approval.

[Read the study](https://neuralautomata.com/experiments/language-nca-one-sixteen/study.html) · [Code and results](experiments/language-nca-1.16/) · [Reproduce](experiments/language-nca-1.16/REPRODUCE.md) · [Download the study](https://neuralautomata.com/downloads/language-nca-one-sixteen.zip)

## Language NCA 1.15

“Replace Perth with Sydney” looks like a correction. What if Mia is quoting someone else? In the [browser lab](https://neuralautomata.com/experiments/language-nca-one-fifteen/), compare a request with a retelling, review an edit and ask where Alice lived before it.

The revised model made the right decision on both sides of 297 of 432 paired trials. Approving every proposal would still have admitted 27 unwanted changes. A review rule blocked those on the same test. On a fresh check of the complete application, 9 of 16 pairs were correct and two hypothetical moves still prompted confirmation.

[Read the study](https://neuralautomata.com/experiments/language-nca-one-fifteen/study.html) · [Code and results](experiments/language-nca-1.15/) · [Reproduce](experiments/language-nca-1.15/REPRODUCE.md) · [Download the study](https://neuralautomata.com/downloads/language-nca-one-fifteen.zip)

## Language NCA 1.13

Mia says Alice lives in Perth. Later, she cannot remember where she parked. Should the model ask about Alice’s city? In the [browser lab](https://neuralautomata.com/experiments/language-nca-one-thirteen/), compare that remark with doubt about the address. Approve a correction and check which city the model recalls for 2017.

The model distinguished both kinds of doubt in 130 of 192 paired trials. With every confirmation and approval granted, 160 of 192 explicit corrections reached XDB. That dropped to 76 of 192 when the speaker omitted the subject. A separate test exposed reversed updates, so the lab also checks the order of values in “replace A with B”.

[Read the study](https://neuralautomata.com/experiments/language-nca-one-thirteen/study.html) · [Code and results](experiments/language-nca-1.13/)

## Language NCA 1.12

Alice lives in Sydney and likes red. Which fact needs checking when someone adds “I am unsure about Alice’s colour”? In the [browser lab](https://neuralautomata.com/experiments/language-nca-one-twelve/), send messages in any order. The writer recognises follow-ups automatically. You decide which updates reach XDB.

The model handled both facts correctly in 660 of 768 controlled conversations with overlapping references. A separate test found that two unrelated remarks could still change which facts went to review.

[Results](experiments/language-nca-1.12/README.md) · [Reproduce the study](experiments/language-nca-1.12/REPRODUCE.md) · [All app versions](https://neuralautomata.com/experiments/index.html#app-versions)

## Language NCA 1.11

Alice lives in Sydney. Dana works as an artist. Later the speaker says “The city is right, but I’m not sure about the job.” In the [browser lab](https://neuralautomata.com/experiments/language-nca-one-eleven/), check which fact the model asks about. Reverse the earlier messages and compare a reference by name with a reference to the first fact.

The writer handled both facts correctly in 576 of 768 controlled conversations. It still sent 56 uncertain claims to review without asking first. You mark the follow-up and approve individual changes before they reach XDB.

[Results](experiments/language-nca-1.11/README.md) · [Reproduce the study](experiments/language-nca-1.11/REPRODUCE.md) · [All app versions](https://neuralautomata.com/experiments/index.html#app-versions)

## Language NCA 1.10

“Alice lives in Sydney, but Dana might live in Hobart.” Which change needs confirmation? In the [browser lab](https://neuralautomata.com/experiments/language-nca-one-ten/), answer the writer’s question and choose which facts to save. Then check what the cellular memory remembers before and after the change.

The writer asked about the right fact in 616 of 768 uncertain cases. It also asked 488 unnecessary questions and missed doubt expressed later in some reports. Each change needs your approval.

[Results](experiments/language-nca-1.10/README.md) · [Reproduce the study](experiments/language-nca-1.10/REPRODUCE.md) · [All app versions](https://neuralautomata.com/experiments/index.html#app-versions)

## Language NCA 1.0

Can a model use a fact that changes after training? In the [browser lab](experiments/language-nca-1.0/viewer/README.md), change Alice’s city and ask where the person Lance trusts lives. Inspect the reads made by a dictionary and a 4 × 4 neural cellular automaton. Compare the model’s draft with a reply assembled from the result.

[Study and local commands](experiments/language-nca-1.0/README.md) · [Standalone lab](experiments/language-nca-1.0/viewer/Language%20NCA%201.0.html)

Run `npm run build` and `npm start`, then open `/experiments/language-nca-one/` on the preview server. Use `npm run test:language-nca` in another terminal for the browser checks.

## Recall NCA 1.11

[Run the interactive lab](https://neuralautomata.com/experiments/recall-nca-one-eleven/) · [Read the comparison study](experiments/recall-nca-1.11/README.md) · [Explore multi-hop recall](experiments/recall-nca-1.11/MULTIHOP.md) · [Reproduce the results](experiments/recall-nca-1.11/REPRODUCE.md)

Rafi and Edda follow the same person. Tell the lab who either one follows and watch it resolve the other name. Then select **Try multi-hop** to see how Lance’s answer leads to a second question about Alice. Change whom Alice trusts and follow the new answer through the grid.

Across 16 scripted conversations and five checkpoints, Recall NCA 1.11 answered [472 of 480 questions](experiments/recall-nca-1.11/results/answers.csv) correctly, up from 309 for 1.10. On a separate [40-question multi-hop replication](experiments/recall-nca-1.11/results/replication.json), every checkpoint answered all 40 correctly. Direct input-cell retrieval and fixed stopping rules tied the full model on that set.

With the preview running, `python -B tools/recall-nca-symmetry-check.py` checks the hosted lab, downloads and offline inference.

## Recall NCA 1.10

[Run the comparison lab](https://neuralautomata.com/experiments/recall-nca-one-ten/) · [Read the study](experiments/recall-nca-1.10/README.md) · [Reproduce the results](experiments/recall-nca-1.10/REPRODUCE.md)

Mara trusts Ivo and follows Zita. If Orla follows the same person as Mara, who does Orla follow? Trace the lookup to Zita, then change “follows” to “trusts” or “helps”. See which speaker supplied the evidence and what happens when two speakers disagree.

On 96 questions from 16 new scripted conversations, each tested across five checkpoints, 1.10 answered [395 of 480 questions](experiments/recall-nca-1.10/results/answers.csv) correctly. Version 1.9 answered 246 correctly. Both used the same neural weights.

With the preview running, `python -B tools/recall-nca-comparison-check.py` checks the hosted lab, both downloads and offline inference.

## Recall NCA 1.9

[Run the shared wording lab](https://neuralautomata.com/experiments/recall-nca-one-nine/) · [Read the study](experiments/recall-nca-1.9/README.md) · [Reproduce the results](experiments/recall-nca-1.9/REPRODUCE.md)

Try “Jules likes blue and lives in Perth.” Have a second speaker add “Same city for Saskia.” Ask where Saskia lives and which colour she likes. Now change the second line to “Saskia does both.” The lab shows which facts the model copied and who reported them. **Save offline lab** includes both models and the grid probe.

On 16 new scripted conversations, 1.9 answered [75 of 96 questions](experiments/recall-nca-1.9/results/answers.csv) correctly, up from 54 for 1.8. It recorded [every intended update with no extras](experiments/recall-nca-1.9/results/sentences.csv) on 45 of 64 turns, up from 26. All five checkpoints produced the same totals.

With the preview running, `python -B tools/recall-nca-shared-check.py` checks the hosted lab, both downloads and offline inference.

## Recall NCA 1.8

[Run the linked facts lab](https://neuralautomata.com/experiments/recall-nca-one-eight/) · [Read the study](experiments/recall-nca-1.8/README.md) · [Reproduce the results](experiments/recall-nca-1.8/REPRODUCE.md)

Try “Baran lives in Hobart, where he works as a baker.” Select either link to ask about Baran’s home or job. Open **Grid probe** to erase a memory cell and ask again. **Save offline lab** includes the trained models and controls.

On 96 questions in 16 new conversations, repeated across five checkpoints, 1.8 answered [408 of 480 questions](experiments/recall-nca-1.8/results/answers.csv) correctly. Version 1.7 answered 214 correctly. When we checked every update in each sentence, 1.8 got [234 of 320 sentences](experiments/recall-nca-1.8/results/sentences.csv) entirely right, up from 92 for 1.7.

With the preview running, `python -B tools/recall-nca-linked-check.py` checks the hosted lab, both downloads and offline inference.

## Recall NCA 1.7

[Run the conversation and reader lab](https://neuralautomata.com/experiments/recall-nca-one-seven/) · [Read the study](experiments/recall-nca-1.7/README.md) · [Reproduce the results](experiments/recall-nca-1.7/REPRODUCE.md)

Try “Davi is the one Maël follows.” Ask who Maël follows, who follows Davi and who Davi follows. Only the first two questions have a known answer. The [Readers experiment](experiments/recall-nca-1.7/readers/README.md) compares three ways to combine evidence from different speakers. **Save offline lab** includes both experiments.

Across five checkpoints, 1.7 answered 177 of 300 questions correctly on a new panel of 60 questions. Version 1.6 answered 39 of 300 correctly. The [question results](experiments/recall-nca-1.7/results/questions.csv) include both models, their answers and the expected answers.

With the preview running, `python -B tools/recall-nca-direction-check.py` checks the hosted lab, both downloads and offline inference.

## Recall NCA 1.6

[Compare the two models](https://neuralautomata.com/experiments/recall-nca-one-six/) · [Read the study](experiments/recall-nca-1.6/README.md) · [Reproduce the results](experiments/recall-nca-1.6/REPRODUCE.md)

Try a correction after another speaker interrupts. Ask where Zoë lives, then check whether her job stayed the same. In the [transplant experiment](experiments/recall-nca-1.6/transition/README.md), swap memory cells and vary the wait before reading the answer. **Save offline lab** includes both experiments.

On [60 questions in 12 new dialogues](experiments/recall-nca-1.6/finalpanel/README.md), each tested across five training seeds, Recall NCA 1.6 answered 293 of 300 correctly. Version 1.5 answered 168 of 300 correctly. Unfamiliar phrasing can still reverse who follows whom.

With the preview running, `python -B tools/recall-nca-context-check.py` checks the hosted lab, both downloads and offline inference.

## Recall NCA 1.5

[Run the English conversation lab](https://neuralautomata.com/experiments/recall-nca-one-five/) · [Read the study](experiments/recall-nca-1.5/README.md) · [Reproduce the results](experiments/recall-nca-1.5/REPRODUCE.md)

Type a short conversation involving up to eight speakers and 16 people. Inspect how the model interpreted each line, ask about six relationships and try changing a single memory at the input corner. **Save offline lab** includes the trained model and controls.

Across five training seeds, the models answered 75 of 75 direct questions and 57 of 75 conversational questions correctly in [six new dialogues](experiments/recall-nca-1.5/fresh/README.md). An unfamiliar phrase can cause the model to skip an update and give an outdated answer.

With the preview running, `python -B tools/recall-nca-language-check.py` checks the hosted lab, both downloads and offline inference.

## Recall NCA 1.4

[Run the relationships and conflict lab](https://neuralautomata.com/experiments/recall-nca-one-four/) · [Read the study](experiments/recall-nca-1.4/README.md) · [Reproduce the results](experiments/recall-nca-1.4/REPRODUCE.md)

One source says Will trusts Maya. The other says he trusts Bill. Retract one report, add distractions and use **Check all four** to see what the grid remembers about Will’s other relationships. **Save offline lab** downloads the trained model and controls together.

Across five seeds, the main model answered all 96 [test histories](experiments/recall-nca-1.4/challenge.csv) correctly after 512 distracting turns. The lab accepts up to 96 structured turns with two labelled sources, 16 names and four relationships. Each source can hold one current answer per person and relationship.

With the preview running, `python tools/recall-nca-relationships-check.py` checks the hosted lab, both downloads and offline inference.

## Recall NCA 1.3

[Run the memory and corrections lab](https://neuralautomata.com/experiments/recall-nca-one-three/) · [Read the study](experiments/recall-nca-1.3/README.md) · [Reproduce the results](experiments/recall-nca-1.3/REPRODUCE.md)

Change Will’s favourite colour and use **Check everyone** to see whether the other answers have changed. Try **Clear processing** with a six-tick wait and compare **Standard** with **Reset-trained**. Both run locally in your browser. **Save offline lab** downloads the models and controls together.

Across five seeds, both models answered every question on the [16-person, 64-statement challenge](experiments/recall-nca-1.3/challenge.csv). Training examples contained at most four people and six statements. The task uses fixed identity vectors, one relationship and four colours. Repeated questions could overwrite facts, so the lab reads each answer from a separate copy of the history.

With the preview running, `python tools/recall-nca-corrections-check.py` checks the hosted lab, both downloads and offline inference.

## Recall NCA 1.2

[Run the name-pair lab](https://neuralautomata.com/experiments/recall-nca-one-two/) · [Read the study](experiments/recall-nca-1.2/README.md) · [Reproduce the results](experiments/recall-nca-1.2/REPRODUCE.md)

Choose two people and their favourite colours. Both models saw each person in training but never saw these two together. Change the question, reverse the facts or use **Check all swaps**. The lab runs the selected checkpoints in your browser. **Save offline lab** keeps the weights and controls together in one HTML file.

On all 15 held-out name pairs, the shared-bit model answered every two-fact question correctly across three seeds. The 1.1 baseline averaged 67.2%. With a third person and no further training, the equal-distance model scored 52.9%. The [measurements](experiments/recall-nca-1.2/verified.csv) include communication cuts, slow-memory tests and a separate set of codes in which every pair has a different overlap pattern.

With the preview running, `python tools/recall-nca-binding-check.py` checks the hosted lab, its downloads and offline inference.

## Recall NCA 1.1

[Open the recorded replay](https://neuralautomata.com/experiments/recall-nca-one-one/) · [Read the study](experiments/recall-nca-1.1/README.md) · [Reproduce the experiments](experiments/recall-nca-1.1/REPRODUCE.md)

Watch a question travel from one corner of a grid to the other. Switch the name at tick 7 and step forward six times. Try the same run with the links cut. The viewer replays measured traces, including failures. Use **Save offline replay** to keep the whole experiment viewer in one HTML file.

The one-rule dual grid averaged 94.4% on held-out questions about familiar pairs of names. Blocking communication reduced accuracy to 25%. When whole name pairs were withheld from training, the same architecture reached only 62.3%, about the score from ignoring the question. The [source and measurements](experiments/recall-nca-1.1/) include 133 checkpoints, tests of the slow memory and an analysis of the 1.0 corner model.

With the site preview running, `python tools/recall-nca-replay-check.py` tests the playback controls, results and offline download.

## Recall NCA 1.0

[Open the ZIPP experiment](https://neuralautomata.com/experiments/recall-nca-one/) · [Run in SoftN](https://neuralautomata.com/softn/#recall-nca-one) · [Download the app](https://neuralautomata.com/downloads/recall-nca-one.softn) · [Research report](experiments/recall-nca-1.0/STUDY.md)

Will likes red. Bill likes gold. Change the question and inspect the cells that predict the next colour. Try clearing the processing grid before the question, then damage the separate memory grid. A dual grid answered 91.7% of held-out questions on one sentence template. A control trained without neighbour messages answered 92.2%. The [code and measurements](experiments/recall-nca-1.0/) include the original pilot, the limits of this task and the effect of training with interruptions.

The build uses the supplied inference weights and portable archive. Run `node experiments/recall-nca-1.0/verify.mjs` to compare both inference backends against PyTorch fixtures. With the site preview running, `python tools/recall-nca-check.py` exercises the site and SoftN player.

## Pattern lab

[Open the Pattern lab](https://neuralautomata.com/experiments/). The 40 experiments use ZIPP in the browser and link to their methods, papers and downloadable measurements. Choose **Browse all 40** for the grouped directory or use Previous and Next. On canvas experiments, use **Keep result** to compare a frame with the next run and **Save PNG** for a copy of both results. The [research programme](https://neuralautomata.com/research/roadmap/) connects the three series to a [persistent-memory benchmark](https://neuralautomata.com/experiments/recall/#benchmark). Each of the 15 series studies can share an exact configuration and step by URL. The [local rules](experiments/LocalRules.md), [neighbourhood experiments](experiments/Neighbours.md) and [guide to emergence](experiments/Emergence.md) include short demonstrations. Each trio has a ZIP with its models, tests, ZIPP and SoftN projects in `site/downloads/`.

* [Recall Conversation](experiments/recall-conversation/README.md) opens with [Chat](experiments/recall-conversation/adapting/README.md), a scratch-trained Transformer with a neural fact reader, multi-step memory and a trainable phrase classifier. Switch to [Story](experiments/recall-conversation/story/README.md) for a controlled comparison. Review details extracted from a passage, correct a fact, start a fresh conversation and test a 65,516-parameter recurrent writer with and without cellular memory. **Discover** learns patterns in repeated visits. You can also [train a language model](https://neuralautomata.com/experiments/recall-conversation/?mode=write) on your own sample sentences. In the [ZIPP demo](https://neuralautomata.com/experiments/recall-conversation/) or [SoftN app](https://neuralautomata.com/softn/#recall-conversation), choose **Open memory** to teach a custom field or compare cell loss before and after sleep. In **Guided chat**, follow the five steps from Mira to Eva’s job. Correct that job and ask again. The [results viewer](https://neuralautomata.com/experiments/recall-conversation/study.html) separates wording tests from 2,880 structured memory paths. The [downloadable kit](https://neuralautomata.com/downloads/recall-conversation.zip) contains the offline app, measurements, training scripts, checks and [SoftN package](https://neuralautomata.com/downloads/recall-conversation.softn).

* [Five Recall labs](experiments/recall-labs/README.md) test Sleep, Contradiction, Forgetting, Association and Dreaming with a frozen Recall 4 checkpoint. The [kit](https://neuralautomata.com/downloads/recall-labs.zip) contains all five offline SoftN apps, the model, measurements and checks. Each lab uses independent memory.
* [Recall 4.3](experiments/conversation/README.md) asks what happens when a previously reliable speaker starts getting things wrong. In a fresh [Zipp](https://neuralautomata.com/experiments/recall/) or [SoftN](https://neuralautomata.com/softn/#recall) session, choose **Try a disagreement**. Use **Next disagreement** between rounds. Pick Sam three times. On the fourth round, correct Recall’s suggestion by choosing Zoe, then pick Zoe twice more. Watch the lead change and ask “What does Ivy like?” to check that her earlier answer survived. In the [change detection study](experiments/conversation/change.md), both schedules resumed correct suggestions after all 36 scripted switches. **Early checks** asked more questions and made fewer mistakes than **Fewer checks**. The [research kit](https://neuralautomata.com/downloads/recall.zip) also covers the [4.2 source scores](experiments/conversation/trust.md), [4.1 clarification study](experiments/conversation/clarification.md) and a separate comparison of the underlying model with matched Transformer and GRU checkpoints. [Recall 3](experiments/discourse/README.md), [Recall 2](experiments/phrasing/README.md) and [Recall 1](experiments/recall/README.md) keep separate memories.
* [Memory and learning](experiments/minds/README.md) tests selective communication, transplanting stored values, redundancy, correction without input and local stopping. Run the five studies or download `minds.zip` for the data and checks.
* [Artificial life](experiments/life/README.md) compares evolution, signalling, food webs, shared maps and exchange. The five projects and the eight starting sets per condition are documented in `life.zip`.
* [Visual computing](experiments/matter/README.md) tests learned image reconstruction, terrain boundaries, circuits, conditional growth and computation under faults. See `matter.zip` for all five projects and training code.
* [Stamp echo](experiments/copy/README.md) learns nine counting decisions. Draw on the stamp and step from 15 to 16 to see eight exact copies.
* [Sorting waves](experiments/sort/README.md) gives a trained neuron a pair of neighbours. Compare a row with changing partners to one divided by a wall.
* [Colour chase](experiments/chase/README.md) counts changes in colour and shape separately. Every cell can change while all the edges stay still.
* [Snow stars](experiments/snow/README.md) grows two six-sided crystals using a neural rule that learned when to freeze. Compare one seed and two.
* [Fireflies](experiments/sync/README.md) gives 144 clocks one way to influence their neighbours. See when closing all but one link across a wall speeds up agreement.
* [Local vote](experiments/vote/README.md) compares two trained voting rules. The same number of errors arranged in a square or a continuous band gives different outcomes.
* [Living ink](experiments/ink/README.md) compares two thresholds on the same 64 × 64 noise. A ring of inhibitory neighbours can turn spots into stripes as the bias changes. Compare the boundary count with a constant reference.
* [Ghost jams](experiments/jam/README.md) uses a 21-parameter neural network trained on the eight local examples of rule 184. A queue can move left when the cars only move right.
* [Sand symmetry](experiments/pile/README.md) compares two update schedules on a 33 × 33 sandpile. A pair can disagree at 993 cells and still finish with every height and toppling count identical.
* [Cue trace](experiments/influence/README.md) tests a trained model on 33,024 pairs of sequences. Change one distant symbol and compare the final predictions with local updates, full prefix communication or only four selected inputs.
* [Pulse traffic](experiments/traffic/README.md) routes two signals through recovering relays. Compare delivery, delay and the number of firings across 1,053 combinations of paths and timing.
* [Memory clock](experiments/clock/README.md) compares two noisy 32-bit stores at equal elapsed time or equal transfers. A slower clock changes how often the bits face errors.
* [Memory swap](experiments/swap/README.md) tests spatial recall with 32 bits, address swaps, paired noisy relays and four storage policies.
* [Freeze frame](experiments/freeze/README.md) compares an active ring and scattered survivors. Stop their neighbours from updating or block outgoing messages as well.
* [Wave maze](experiments/maze/README.md) compares breadth-first search, an excitable wave and a trained local firing rule on 12 held-out layouts.
* [Bloom](experiments/bloom/README.md) combines hand-written position transport with a trained, recurrent colour update. Compare a complete wipe with leaving four dark corner cells. The latter can repair one trained flower from the surviving signals.
* [Afterimage](experiments/afterimage/README.md) compares hidden neighbour copies with local filling and frame replay. Clearing just the visible layer and clearing all state produce different outcomes after the input is cut.
* [Pulse Garden](experiments/pulse/SOFTN.md) is a hand-written excitable automaton. Change the gap in a three-cell wall to see when a pulse crosses. The [SoftN app](experiments/pulse/pulse-garden.softn) runs the same rule in a portable container. Run `python experiments/pulse/pack.py` after editing its sources. The web lab uses a ZIPP graph tested against that rule.

Run `python tools/pattern-check.py` to test the controls, touch and keyboard input, CSV and SoftN downloads, and both ZIPP backends. Supply an optional preview or production base URL as for the playground checks below.

## Portable projects

**[Try Recall 7.1](https://neuralautomata.com/softn/#recall-seven-one)** · Give a project a name, change it, then come back to it after a detour. Inspect what the writer actually saw and which details the checker supplied. [Download the SoftN app](https://neuralautomata.com/downloads/recall-seven-one.softn) or read the [research report](experiments/recall-six/v71/README.md). The writer runs on your device with ZIPP. Use fictional details. A privacy request can reset recent context but does not remove older saved copies or approved facts.


The [SoftN directory](https://neuralautomata.com/softn/) lists 59 projects in eight categories. Search by title or description, choose a category and browse six apps per page. The URL keeps filters and page number. The compact Pattern lab and player menus also search by title.

**[Chat with Recall 6.3](https://neuralautomata.com/softn/#recall-six-three)** · Say “I’m based in Perth. Nora calls Cairns home.” Ask about Nora, chat about a hobby for a while, then come back to your question. [Download the offline SoftN app](https://neuralautomata.com/downloads/recall-six-three.softn) or read the [training and benchmark notes](experiments/recall-six/v63/README.md). The ZIPP writer and memory run on your device. Only details you review and approve can carry over into a new chat.

**[Chat with Recall 6.2](https://neuralautomata.com/softn/#recall-six-two)** · Try “hey”, then teach Recall a few fictional details and ask a follow-up. [Download the offline SoftN app](https://neuralautomata.com/downloads/recall-six-two.softn) or read the [training and benchmark notes](experiments/recall-six/v62/README.md). Each version has separate on-device storage.

[Recall 6.1](https://neuralautomata.com/softn/#recall-six-one) fine-tunes the scratch-trained writer on conversation and evidence. [Recall 6](https://neuralautomata.com/softn/#recall-six) compares the frozen Recall Chat writer with approved memory, a temporary graph, and both capabilities. See the [6.1 results](experiments/recall-six/v61/REPORT.md) and [6.0 study](experiments/recall-six/REPORT.md). The repository includes the packed inference models. Source corpora, training checkpoints and local review records stay outside the website.

[Recall Chat](https://neuralautomata.com/softn/#recall-chat) isolates a scratch-trained 49.75M-parameter writer. The [download](https://neuralautomata.com/downloads/recall-chat.softn) includes the weights and ZIPP inference code. See the [technical paper](https://neuralautomata.com/research/recall-chat/) and [build notes](experiments/recall-chat/README.md). The WASM host and worker modules use the same SoftN release as the player.

[Selected research](https://neuralautomata.com/softn/?category=selected-research) includes [Cellular memory](https://neuralautomata.com/softn/#cellular-memory) and [Byte-level language](https://neuralautomata.com/softn/#causal-language), which use the trained weights locally. [Local texture editing](https://neuralautomata.com/softn/#texture-editing) uses recorded 32-step outputs to fit the SoftN instruction budget. Explore two seeds, three styles, sixteen positions, three margins and local or full redraws. Measurements use the original outputs before display rounding. Run `node tools/record-texture.mjs` to regenerate them. The ZIPP playground offers custom seeds, full placement and JSON export.

The build packages each study with an `experiment` field in `src/content.mjs` and links it from the article, playground and directory. Add the panel in `src/playground.mjs`, its web controller in `src/playground-ui.mjs` and a `mount` export in `src/guest-<id>.mjs`. The build requires a panel and guest module for every interactive study. Test with `python tools/selected-check.py` and `python tools/catalogue-check.py` against the running preview.

[Signal reach](experiments/reach/README.md) diagrams which inputs can potentially reach a sequence output. [Relay brain](experiments/relay/README.md) shows a pulse crossing three clocked layers. Both run hand-written rules. The player also includes the five memory studies, five visual computing projects, five artificial life projects, Stamp echo, Sorting waves, Colour chase, Snow stars, Fireflies, Local vote, Living ink, Ghost jams, Sand symmetry, Cue trace, Pulse traffic, Memory clock, Memory swap, Freeze frame, Wave maze and Pulse Garden.

* The build creates 40 packages from shared components in `src/` and `experiments/` with `tools/trials.mjs`. Each has a local icon, font, licence and permission-free manifest. Recall Conversation, Recall, Stamp echo, Sorting waves, Snow stars, Local vote, Ghost jams and Cue trace run their learned checkpoints in portable JavaScript. Colour chase, Fireflies, Living ink, Sand symmetry, Pulse traffic, Memory clock, Memory swap and Wave maze use equivalent portable rules. Freeze frame reproduces precomputed ZIPP frames, masks and metrics for seed 1. The browser runs all five schedules live.
* To rebuild the other apps run the `pack.py` script in each of `experiments/pulse`, `experiments/reach` and `experiments/relay`. They also have standalone HTML entry points.
* Serve the player over HTTP or HTTPS. When the website is opened directly from disk, download the corresponding file for a SoftN player. The live ZIPP graphs can run directly from disk.
* Run `python tools/trial-check.py http://127.0.0.1:4190` with the preview running. This uses Chrome with Playwright to test desktop and phone-sized layouts, browser graphs, container interactions and the bytes of the original 18 downloads. Append `--new` to test only Stamp echo, Sorting waves and Colour chase. Run `python tools/series-check.py http://127.0.0.1:4190` to compare the new series across ZIPP and SoftN, including share links. Run `python tools/recall-check.py` to test memory persistence, damage and downloads across both ZIPP backends and SoftN. Run `python tools/compare-check.py` for saved frames and PNG exports. Run `python tools/nav-check.py` to test the grouped menus, keyboard navigation and narrow touch screens.
* The player loads the JavaScript lite subset of [SoftN container 0.0.71](https://github.com/f2i-com/softn.com/tree/69282b59fed155e7b9d30f077ad20dfa4fdbb3f5/packages/%40softn/container) from `public/softn/runtime/0.0.71/`. The versioned URL keeps the entry point, workers, ZIPP engine and imports together. Unversioned 0.0.70 files remain available to cached players. The [runtime manifest](tools/softn-0.0.71.json) pins each shipped file by SHA-256. The Apache licence and notice are alongside it. Only the player directory uses the separate policy for sandboxed guest styles, workers and local resources.

## Build and preview

Use Node.js 22 or newer and Git LFS. The historical Recall 6.5 Large writer uses Git LFS. Run `git lfs pull` after cloning if it was not fetched automatically. The production server only serves static files.

```sh
npm ci
npm run build
npm test
npm start
```

Open [the preview](http://127.0.0.1:4190/). To use another port run `node tools/preview.mjs 4191`. The only build dependency is esbuild. `npm test` checks the HTML links, trained checkpoints, control interventions, and ZIPP graphs against stored measurements. Rebuilding the checkpoints is optional and requires the original research folders.

For Recall 4.3, run the [change detection, recovery and dialogue checks](experiments/conversation/README.md#conversations-and-reproduction) with Node.js 24. With the preview running, use [`python tools/change-check.py`](tools/change-check.py) to test changes of lead and [`python tools/trust-check.py`](tools/trust-check.py) for the earlier source score and clarification checks. The browser checks cover both Zipp backends and SoftN on desktop and phone layouts. Append a base URL to check another build.

The optional browser suite needs Python Playwright and an installed Chrome browser. Run `python tools/browser-check.py` on the offline site, or `python tools/browser-check.py http://127.0.0.1:4190/` with the preview running. It tests controls, exports, language sampling, navigation, mobile layouts and the JavaScript fallback. `python tools/capture.py` regenerates the social preview in `public/` and the homepage screenshots in `checks/`. Rebuild afterwards.

## Publishing

Upload the **contents** of `site/` to the document root of neuralautomata.com, including `.htaccess` for Apache. The upload ZIP has the same layout. Keep your host’s TLS and domain redirects. On a different host use `index.html` as the directory index, set `404.html` as the error page and allow WebAssembly in any content security policy. The generated directory pages also forward four older URLs to the relevant sections. Test `/playground/#memory`, `/playground/#language` and `/playground/#texture` on HTTPS after publishing. No database, API key, Python installation or second domain is required.

Run `python tools/package.py` after a clean build to produce separate source and upload archives in `release/`.

## Editing

- `src/content.mjs` holds the study copy, tables and evidence links. The first three studies appear on the homepage and correspond to the three playground experiments.
- `src/pages.mjs` defines the page layouts. `src/illustrations.mjs` makes the study graphics. The texture illustration uses the trained weights.
- `src/automaton.mjs` draws the homepage. `src/lattice.mjs` calculates a generation on a 27 × 27 × 27 lattice with a ZIPP graph.
- `src/playground.mjs` and `src/playground-ui.mjs` provide controls and visualisations. Each experiment can save the displayed run, its settings and the underlying numerical state to JSON. This includes any text entered in the language demo.
- `public/` contains the styles, downloaded evidence, local fonts and hosting settings. Edit the sources, then build to refresh `site/`.
- `engine/zipp.mjs` runs the two baseline models and `texture/zipp.mjs` implements the local denoiser. The ordinary JavaScript reference ports serve as test oracles. The original playground uses ZIPP for all three live experiments.
- The `src/series.mjs` registry and `src/studio-ui.mjs` connect study modules to both players. Each study owns its controls, state, scoring, local rule and render function. All linked page scripts and styles are versioned by content when built, so changes generate a new URL even within an existing cache lifetime.
- The `src/rules-*` modules and `src/local-rules.mjs` define the latest three experiments. `public/compare.js` compares Pattern lab measurements and images locally.
- The `src/neighbour*` modules define the three neighbourhood experiments. `src/lab-nav.mjs` and `public/site.js` connect each page and SoftN project to its set of 33 links.
- The `src/emergence*` modules hold the controls, canvas views, and research notes for Living ink, Ghost jams and Sand symmetry. `tools/emergence-previews.mjs` generates their thumbnails by running the same models. Each experiment has a `test.mjs` script that validates its measurements and compares the portable model with both ZIPP backends.
- `src/followup-notes.mjs` holds the results for Cue trace, Pulse traffic and Memory clock. Their web and portable builds share `src/followups.mjs`, `src/followup-ui.mjs` and `src/followup-plots.mjs`. Use `node experiments/influence/measure.mjs --check` to repeat the full paired evaluation.
- `src/patterns.mjs` contains Pattern lab research notes and links, `src/patterns-ui.mjs` coordinates the three grids, and `tools/previews.mjs` renders their initial states for the gallery. Model and measurement scripts live in `experiments/`.

## Provenance

The active browser runtime is [ZIPP GPU Lab at f229409](https://github.com/f2i-com/zipp.org/tree/f229409374e4beab961f139ebf79d2262b1ae05c/crates/zipp-wasm/gpu-lab), pinned to the same revision used by the Studio. The unmodified files in `zipp/` match the Git objects in the project's local upstream checkout. The site includes the ZIPP Apache licence and notice. It runs the prepared tensor graphs with WebAssembly kernels, falling back to ZIPP’s JavaScript CPU backend. No GPU is required. Sampling, interaction and drawing happen in the browser.

The original [native PyTorch lab](https://github.com/f2i-com/neuralautomata.com/tree/3393d4abbfe59ef89b786730f778e49dbd27bf7d) supplies the memory and language experiments. Details and hashes are in `engine/tools/README.md` and `engine/weights.js`. Browser tests compare outputs against the archived fixtures. The sampling generator matches the original browser code, so generated passages can differ from Python. The tables report the project’s prior experiments. Those earlier studies use archived data. The Pattern lab has separate training scripts for Stamp echo, Sorting waves, Bloom, Afterimage, Wave maze, Ghost jams, Snow stars, Local vote and Cue trace. Each experiment documents its own rules and measurements.

| Study | Evidence from the NeuralAutomata workspace |
| --- | --- |
| Cellular memory and byte language | `Neural-Automata-Websites-Source/Neural-Automata-Websites/reference/RESULTS.md` and the corresponding exported models |
| Local texture editing | `purpose-research/image/` model, reference implementation, pairs and pooled measurements |
| Story recall | `purpose-research/language/README.md` and `probe.json` |
| Message passing | `purpose-research/belief/README.md` and `results.json` |
| Learning a growth rule | `model-maker/study/README.md` and `results.json` |

The original native lab is available at [commit 3393d4a](https://github.com/f2i-com/neuralautomata.com/tree/3393d4abbfe59ef89b786730f778e49dbd27bf7d). To train those models, check out that revision in a separate worktree with `git worktree add --detach ../neuralautomata-native 3393d4abbfe59ef89b786730f778e49dbd27bf7d` and follow its README. The website includes measurements from the other studies in `public/data/`. The baseline, ZIPP and fonts include their own licence files.
