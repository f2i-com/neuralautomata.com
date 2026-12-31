# What Recall 6.3 remembers in conversation

[Play the demo](https://neuralautomata.com/softn/#recall-six-three) · [Training and selection](../README.md) · [Independent test questions](protocol.mjs) · [Earlier evaluation](../../v62/eval/README.md)

**The new reader recovered 17 of 18 delayed answers.** With the older inputs, both writers scored zero. The new writer also handled more alternate phrasing when fed identical prompts. Repeated replies fell, though several follow-ups went off topic. On the older factual test, 6.3 produced fewer correct pairs before checking.

| New factual tests | Turns | 6.2 draft | 6.3 draft | 6.2 shown | 6.3 shown |
| --- | ---: | ---: | ---: | ---: | ---: |
| Conventional control | 24 | 24 | 24 | 24 | 24 |
| Change the question | 24 | 18 | 24 | 2 | 12 |
| Change the statement | 24 | 18 | 24 | 6 | 18 |
| Both changed sets combined | 48 | 36 | 48 | 8 | 30 |
| Corrected city after a delay | 6 | 0 | 5 | 0 | 5 |
| Second person’s city after a delay | 6 | 0 | 6 | 0 | 6 |
| Speaker’s city after a delay | 6 | 0 | 6 | 0 | 6 |

The number of paraphrases answered correctly for both possible values rose from 4/24 to 15/24 in the displayed answers. The checker withheld 18 correct 6.3 drafts when the reader lacked support. For example, it failed to recognise “Any chance you remember where I live?” Showing every guess would inflate this test result and lose the evidence check.

Five of the six longer conversations recovered all three cities. Both writers omitted at least 11 earlier turns from the prompt at the final questions. The 6.3 reader supplied evidence in 17 cases. For the remaining question, “Where does Will live?”, the reader did not resolve the name. The writer answered with the speaker’s city. The app declined to give that unsupported answer.

| Ten conversations, 40 displayed replies | 6.2 | 6.3 |
| --- | ---: | ---: |
| Distinct three-word openings | 12 | 24 |
| Most frequent opening count | 16 | 5 |
| Repeats of a previous reply in the same chat | 6 | 1 |
| Includes a new non-generic word | 20 | 36 |
| Meets the explicit topic cue | 26 | 14 |
| Topic cue plus a new word | 12 | 13 |
| Ends or continues with a question | 38 | 38 |

For the combined cue, opening turns went from 4 to 5 out of 10, continuations from 3 to 2 out of 20, and switches from 5 to 6 out of 10. Fewer replies repeated a whole sentence, but questions still dominated. The 6.3 writer had 24 distinct openings against 11 for 6.2. The app changed one social answer per release. The other listed counts were identical for drafts and displayed replies except for question counts, which were 39/40 for both drafts.

After “I took a different route along the coast,” 6.2 repeated “What do you like about long walks?” The new reply was “That sounds lovely. What did you see there?” Other exchanges lost the thread. After the user described a bicycle repair and a quick ride, 6.3 asked “What was the first phrase you learned?”

## How to read the tests

A **draft** is the neural writer’s own text. A **shown** factual answer must be both correct and verified. The app can withhold a correct guess if its reader cannot establish the underlying fact, or fix a wrong draft if it has the right evidence. Social replies have no factual requirement. A change in the reader can affect both scores because the reader chooses evidence *before* the writer sees the question.

The [protocol](protocol.mjs) and questions were frozen before running the 6.2 control. Their [harness](chats.mjs) executes both packed models through the ZIPP CPU SIMD decoder in combined mode D. There are 220 new turns and 114 from the earlier 6.2 challenge per release. Only user messages and displayed replies enter the next exchange. The expected answer and grading vocabulary never enter the request. The complete case list has SHA-256 `15433ec2e2f2285159e9bc14a852b9e082c0253f4e5ecb99abd428fe002abdef`.

### Unfamiliar wording

Twelve examples each have two possible values. Each version receives the same ordinary statement and question, then variants changing either the question or the statement independently in fresh chats. The introductory statement has a neutral “Okay.” reply. This isolates the effect of changing one side. The 48 changed cases cover name, home city, work, pet, instrument and hobby. Each pair requires success with **both** values. The [grader](protocol.mjs) accepts a bare answer or selected short claims. It rejects additional details, a question instead of a claim, an incorrect subject and unsupported display text. These small sets reflect specific paraphrases, not the full space of ways to say the same thing.

### Longer chats

Six continuous 18-turn chats introduce two other people, the speaker’s city and a correction. After 11 unrelated turns we ask three city questions, rotating their order. The same app session supplies the previous displayed replies. No fact is approved or saved. This tests within-chat recall after the writer has dropped earlier text. The 160-token neural input stays fixed. The 6.3 reader can search user statements from up to 64 turns back and include relevant evidence.

### Conversational variety

Ten four-turn exchanges start with a topic, continue twice and switch on the last turn. The content cue requires at least four words, a word associated with the current topic, no obsolete topic cue on a switch and a non-generic word absent from the current question and all earlier exchanges. The vocabulary is fixed per topic. “Fresh” in the machine output means a new word by this test. An answer can add a word without being useful, or use a good synonym outside the list.

We also count distinct three-word openings across the 40 replies and exact repeats within each conversation after normalisation. A reply can repeat an idea while using different words. The [report](report.mjs) builds a shuffled review file locally. No human fluency ratings have been collected.

## What comes from the reader?

We added a [writer swap](ablation.mjs) after freezing the primary tests. Each writer receives exactly the same recorded tokens from each app. The 90 factual requests per reader cover 24 conventional controls, 24 alternate questions, 24 alternate statements and 18 delayed questions. The model sees token IDs only. We score drafts without the checker. The four conditions generate 360 answers in total.

| Recorded reader inputs | 6.2 writer | 6.3 writer |
| --- | ---: | ---: |
| 6.2, ordinary controls | 24/24 | 24/24 |
| 6.3, ordinary controls | 24/24 | 24/24 |
| 6.2, alternate wording | 36/48 | 46/48 |
| 6.3, alternate wording | 42/48 | 48/48 |
| 6.2, delayed facts | 0/18 | 0/18 |
| 6.3, delayed facts | 17/18 | 17/18 |

Both on-version replays matched all 90 original ZIPP answer token sequences per release. The improvement on delayed questions depends on the **input**. Even the older writer could use the retrieved facts. On alternate questions, 6.3 scored 24/24 with either set of inputs, compared with 18/24 for the older writer. On alternate statements, 6.3 scored 22/24 with the old reader and 24/24 with the new one.

Within each row the only change is the writer’s weights. Comparing rows also changes which evidence reached the model. The short histories are fixed. The long chats include each version’s own earlier responses, so their difference includes both evidence selection and the effect of prior dialogue.

To repeat this extra analysis after the full run, use

```powershell
node experiments/recall-six/v63/eval/ablation.mjs checks/63/full/chats cuda:0
```

Read `chats/swap/results.json`. The earlier release and new release each have a consistency check against the 90 WebAssembly outputs from that release.

## Earlier direct writer pilot

The [direct pilot](../../v61/challenge/fresh/) gives the writer three statements in one message, or two conversational turns with its own earlier reply. It bypasses the reader and the checker. Each writer generated 90 responses. The rerun of 6.2 matched all 90 prior input and output token sequences.

| Measure | 6.2 | 6.3 |
| --- | ---: | ---: |
| Exact value or claim | 25/30 | 26/30 |
| First, middle, last statement out of ten each | 8, 8, 9 | 9, 8, 9 |
| All three people right | 7/10 | 6/10 |
| Open question with a listed topic word | 23/30 | 14/30 |
| Greeting cue | 5/10 | 5/10 |

The topic cue lost 14 cases and gained five. Both writers asked a question in 28 of 30 second replies. For “Can we switch to talking about astronomy?” the 6.2 reply was “Sure! What interests you about astronomy?” The 6.3 reply was “Sure! What do you look for in the night sky?” The score missed the second response because its words were absent from the topic list. Other misses were generic. After a switch to calligraphy, 6.3 asked “What are you working on at the moment?” Automatic scores alone cannot distinguish these cases reliably.

## Earlier 114-turn app challenge

All 114 replayed 6.2 input IDs, output token sequences and displayed replies matched the earlier release. The 6.3 runs use the same 114 cases and grading rules. Full wording and caveats appear in the [original protocol](../../v62/eval/README.md).

| Earlier test | Turns | 6.2 draft | 6.3 draft | 6.2 shown | 6.3 shown |
| --- | ---: | ---: | ---: | ---: | ---: |
| Three people | 36 | 33 | 31 | 36 | 36 |
| Visible speaker details | 8 | 8 | 8 | 8 | 8 |
| Approved speaker details after reset | 8 | 8 | 8 | 8 | 8 |
| One possible referent | 8 | 8 | 7 | 8 | 8 |
| Changed value | 16 | 15 | 14 | 16 | 16 |
| Earlier clarification cue | 8 | 1 | 0 | 0 | 0 |
| Greeting cue | 10 | 8 | 7 | 7 | 6 |
| Topical question adding a word | 10 | 0 | 6 | 0 | 6 |
| Same cue after a topic switch | 10 | 7 | 4 | 7 | 4 |

Across the 76 unambiguous factual turns the writer fell from 72 to 68 correct drafts. Both versions displayed 76 correct answers. As in the earlier study, the literal clarification cue missed all eight displayed questions naming the alternatives. For instance, both versions asked “Do you mean Anisa or Casey?” All eight pairs of displayed clarifications matched between versions.

## Legacy matched comparisons

Each of 500 fictional worlds has a pair of questions with two different correct answers. A pass requires both sides. These comparisons hold the Recall 6 prompts fixed. A reads recent messages, B adds a direct memory read, C builds a temporary graph and D combines approved memory with that graph. A separate [route replay](routes.mjs) checks whether the 6.3 reader actually prepares the same requests.

| Measure | 6.2 | 6.3 |
| --- | ---: | ---: |
| Raw A / B / C out of 500 each | 141 / 166 / 380 | 161 / 185 / 360 |
| Raw D | 477/500 | 455/500 |
| D after reset, direct | 25/25 | 24/25 |
| D after reset, multiple steps | 72/75 | 71/75 |
| D, ordered evidence | 192/200 | 190/200 |
| D, evidence order shuffled | 155/200 | 154/200 |
| D, three sampling seeds after multi-step reset | 209/225 | 190/225 |
| D, prefers the correct candidate on both sides | 165/500 | 172/500 |
| D after checking | 500/500 | 500/500 |
| D, accepted verbatim by the checker, individual replies | 809/1,000 | 943/1,000 |

Five strict D pairs improved and 27 regressed. The paired difference was −4.4 percentage points (95% interval −6.6 to −2.2). Even giving every unresolved 6.3 draft a pass would bring it to only 465/500. Pair validity and verbatim acceptance measure different things. A draft can express the correct value in an acceptable alternate form yet still need standardising for display, while one wrong answer loses a whole pair.

The multi-step greedy difference was −1.33 points (−6.67 to +4). Across three sampling seeds, D fell 8.44 points (−14.67 to −2.22). B scored 0/225 in both versions. The candidate ranking difference was +1.4 points (−1.8 to +4.6). Intervals resample paired worlds 10,000 times, averaging seeds within each world. They exclude uncertainty from training, wording choice and model selection.

The 6.3 run completed 19,080 scheduled turns and 900 additional samples. The independent route replay reproduced all 4,880 main, stress and open input ID sequences. Evidence metadata changed on 1,050 main turns. No verification decision changed and no checked response used stale state. Checked text changed on eight stress and four open turns. The 4,800 main checked replies were unchanged. The open replay uses the original preceding text. The new conversations instead follow each version’s displayed replies.

## Overlap and numerical checks

The [overlap check](overlap.py) reconstructed 193,980 examples with 190,322 unique training inputs and 3,904 examples with 3,852 unique development inputs. They had no identical training and development input sequences. No exact full-input match occurred in the main, control, stress, open, app or direct pilot requests. The reverse run reorders the main requests. The only normalised input match was the same opening greeting in the earlier direct pilot in each arm.

After folding case, punctuation and spacing, none of the 12 alternate question texts, 24 alternate statement texts or 40 social messages matched a single user message in this adaptation. Four of the eleven distinct control questions, three of 35 long-chat context messages and the speaker’s city question did occur. This check cannot exclude exposure to similar structures or earlier training data. These are small scripted English tasks. New dialogues and independent human review would be needed to establish broader gains.

The CPU smoke run matched all 96 greedy WebAssembly decisions, with a maximum absolute error below 0.0000064 in 192 candidate scores.

## Reproduce

Run from the site root with Node 22.12 or later, Python 3.11, PyTorch, NumPy and tokenizers. Install the website dependencies with `npm ci` and build with `npm run build`. Use fresh output folders when changing devices, code or weights.

```powershell
$lab = 'experiments/recall-six/v63'
node "$lab/benchmark.mjs" --smoke --device cpu --out checks/63/smoke
node "$lab/benchmark.mjs" --full --device cuda:0 --out checks/63/full
```

The smoke test checks the CPU writer against WebAssembly. The full command builds fresh controls, then runs the candidate, route replay, both app suites, direct writer pilot and overlap checks. A CPU is sufficient with a longer runtime. Set `--workers 2` for fewer concurrent app sessions. To run only the app questions and local review export, use

```powershell
$probe = 'experiments/recall-six/v63/eval/chats.mjs'
$out = 'checks/63/app-only'
node $probe freeze $out
node $probe v62 $out 4
node $probe v63 $out 4
node $probe report $out
```

The recorded comparisons pass `--original` and `--prior` to reuse previously measured Recall 6 and 6.2 controls. These options take existing result folders with matching settings. The candidate uses an isolated copy of the original harness. File and field names there retain earlier version labels. [Comparison](comparison.mjs) checks both model digests, verifies request and response file locks, and compares the request sequences before reporting paired changes in `v63/against-v62.json`. Other useful outputs include `v63/v63-routes.json`, `chats/results.json`, `fresh/v63/results.json` and `overlap.json`.
