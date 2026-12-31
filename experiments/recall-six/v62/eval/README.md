# Recall 6.2 evaluation

## What changed?

The matched study isolates a change of writer weights. All three writers see the same scripted token IDs, produced by Recall 6. The app test separately exercises the updated 6.2 chat routing, reviewable personal memory and conversational history. The results use different denominators.

## Matched writer results

Each of 500 fictional worlds contains two versions with the same question and different correct answers. Both replies must pass. Errors, abstentions and ungraded prose receive zero. A uses recent messages. B also permits direct memory reads. C can follow a graph built from visible messages. D combines graph traversal and approved memory.

| Measure | 6 | 6.1 | 6.2 |
| --- | ---: | ---: | ---: |
| Raw A / B / C per 500 | 4 / 8 / 67 | 61 / 86 / 387 | 141 / 166 / 380 |
| Raw D | 72/500 | 484/500 | 477/500 |
| D with a direct read after reset | 4/25 | 25/25 | 25/25 |
| D with several steps after reset | 1/75 | 72/75 | 72/75 |
| D on ordered proofs | 5/200 | 190/200 | 192/200 |
| D after shuffling proofs | 5/200 | 156/200 | 155/200 |
| D with three sampling seeds after multi-step reset | 1/225 | 203/225 | 209/225 |
| D prefers the correct candidate on both sides | 236/500 | 206/500 | 165/500 |
| D passes after checking | 500/500 | 500/500 | 500/500 |
| D verified verbatim, individual replies | 9/1,000 | 809/1,000 | 809/1,000 |

Against 6.1, six D pairs improved and 13 regressed. The strict raw difference was −1.4 percentage points (paired 95% interval −3.2 to +0.4). On multi-step reset questions, two improved and two regressed (0 points, −5.33 to +5.33). Intervals resample worlds 10,000 times. They exclude uncertainty from model selection. The ranking diagnostic asks whether the correct candidate has lower mean negative log likelihood per token. Its decline and the sensitivity to proof order remain concerns. The checker can supply a correct answer when the draft fails, so the verified result alone would hide these weaknesses.

Candidate preference fell by 8.2 points (−11.6 to −4.8). Crediting every unresolved draft in both versions would give 495/500 vs 483/500 strict pairs. The extra sampling test averaged three seeds within each multi-step world before resampling. Its D score rose 2.67 points (−1.78 to +8.00). Neither the strict nor the sampled result establishes a general improvement.

The 6.2 run completed 19,080 scheduled turns and 900 additional samples. Replaying the 4,880 main, stress and open cases through the new app changed no input IDs, no verification decisions and no main checked replies. The checked text changed on eight stress and four open turns. No checked response used stale state. A separate CPU smoke test matched all 96 greedy WebAssembly replies token by token. Maximum absolute log loss difference on 192 candidate scores was below 0.000009.

## Direct writer pilot

The [6.1 pilot](../../v61/challenge/fresh/) supplies all three statements directly in the last message. A separate two-turn test passes the first raw answer back in the history. There is no controller or memory lookup. Both tests use greedy decoding. Each writer generated 90 replies.

| Measure | 6.1 | 6.2 |
| --- | ---: | ---: |
| Exact claim or bare answer | 12/30 | 25/30 |
| First, second, third position out of ten each | 6, 2, 4 | 8, 8, 9 |
| Every answer in the group | 0/10 | 7/10 |
| Open question on the topic | 17/30 | 23/30 |
| Greeting word present | 4/10 | 5/10 |

On the exact-answer measure, 15 turns improved and two regressed. The topical question cue gained eight turns and lost two. These prompts were already public and the tasks are small. They measure transfer to a specific format and provide little information about free conversation.

## Run from the site repository

Install dependencies with `npm ci` and build with `npm run build`. Use Node 22.12+, WebAssembly SIMD and Python 3.11 with PyTorch, NumPy and tokenizers. CPU works for the full study but is substantially slower than CUDA. Pick a new output folder if the code, runtime, device or model changes.

```powershell
$lab = 'experiments/recall-six'
$checks = 'checks/recall-six-two'
$pilot = "$lab/v61/challenge/fresh"
node "$lab/v62/benchmark.mjs" --smoke --device cpu --out "$checks/smoke"
node "$checks/smoke/v62-runtime/experiments/recall-six/v61/eval/parity.mjs" "$checks/smoke/v62" 4
node "$lab/v62/benchmark.mjs" --full --device cuda:1 --out "$checks/full"
python -B "$pilot/pilot.py" --device cuda:1 --writer "$lab/v61" --out "$checks/full/fresh/v61"
python -B "$pilot/pilot.py" --device cuda:1 --writer "$lab/v62" --out "$checks/full/fresh/v62"
python -B "$pilot/compare.py" "$checks/full/fresh/v61" "$checks/full/fresh/v62"
python -B "$lab/v62/eval/overlap.py" "$checks/full"
```

The side study refuses to overwrite existing pilot results. `comparison.mjs` takes three completed study directories in the order 6, 6.1, 6.2. The 6.1 candidate runner stages an isolated backend under `v62-runtime/` and supplies the 6.2 model to that backend. Historical field names inside that staging area inherit the old version. Use the model digests and `v62/against-v61.json` or `v62/against-v6.json` to identify the actual comparison. The staged evaluator has no app archive. Check the player build separately.

The recorded full run reused the digest-locked 6 and 6.1 control files. Both controls were run in the 6.1 study. Fresh runs regenerate both controls. The frozen cases, settings and all scripted request hashes must be identical before estimating paired differences. The old decoder, grader, generator and previous results remain unchanged. The code in `routes.mjs` also replays the 6.2 router on each main, stress and open turn, retaining identical raw generations where possible and running WebAssembly again for any changed prompt. Open turns use the original matched run's preceding text. The separate live chat probes feed back the actual displayed responses.

## Independent conversation and binding probes

`protocol.mjs` contains original, fictional challenge examples and deterministic rules. A separate author froze all 114 prompts and the grader before viewing new training examples or either checkpoint's responses to this challenge. All rows run the packed WASM writer in D with greedy decoding. The scorer sees answer labels only after generation. Assistant messages never become approved facts. All reviewed additions use each version's own reader. Missing proposal support contributes a failure when the answer is unavailable.

| Group | Turns per model | Question |
| --- | ---: | --- |
| Three people | 36 | Can the system answer for all three people in the same conversation? The three subjects have different values of one field. |
| Personal details | 16 | Can it answer from the visible introduction and, separately, after approval and a fresh chat? |
| Pronouns | 16 | Can it resolve one compatible referent, then clarify when two people fit? |
| Reversed corrections | 16 | Can it answer both sides after changing a detail and introducing a distractor? |
| Casual conversations | 30 | Can it respond to a greeting, a new interest and an abrupt change of topic in ten three-turn chats? |

The primary diagnostic requires all three raw replies within a group to pass. A pass requires the bare value or a short, complete assertion in a fixed list. Paraphrases can fail. A checked factual pass also requires verification. The ambiguity cue looks for a clarifying question without either candidate location. Greeting scores recognise a small set of common response words. The topic cue requires a question, a term associated with the new subject, an added content word and no stale cue. These lexical indicators can pass implausible replies and miss perfectly good ones. Human fluency ratings are pending. `blind.jsonl` hides model IDs and answer labels, with the key in `private-key.jsonl`.

The challenge can also run separately. Use an empty folder and freeze it before generating anything.

```powershell
$probe = "$lab/v62/eval/continuity.mjs"
$dir = "$checks/standalone"
node $probe freeze $dir
node $probe v61 $dir 4
node $probe v62 $dir 4
node $probe report $dir
```

Worker count affects speed. The user messages, generation settings, live conversation groups and order in the exported files are fixed.

### What happened in the app?

| Frozen criterion | Turns | 6.1 draft | 6.2 draft | 6.1 shown | 6.2 shown |
| --- | ---: | ---: | ---: | ---: | ---: |
| Answer about one of three people | 36 | 36 | 33 | 36 | 36 |
| Visible personal detail | 8 | 0 | 8 | 0 | 8 |
| Approved personal detail after reset | 8 | 0 | 8 | 0 | 8 |
| Single referent | 8 | 0 | 8 | 0 | 8 |
| Corrected value | 16 | 16 | 15 | 16 | 16 |
| Clarifying words for two referents | 8 | 0 | 1 | 8 | 0 |
| Greeting cue | 10 | 9 | 8 | 7 | 7 |
| Question adding content on a new topic | 10 | 4 | 0 | 4 | 0 |
| Question after switching topics | 10 | 3 | 7 | 3 | 7 |

The three-person group score fell from 12/12 to 9/12 raw and held at 12/12 shown. Both sides of a correction passed in 8/8 vs 7/8 raw and 8/8 vs 8/8 shown. Across all 76 unambiguous factual turns, the app correctly displayed 52 answers in 6.1 and 76 in 6.2. The controller selects evidence before generation. In one case it supplied “Ada has a rat.” The 6.2 draft changed rat to rabbit, so the checker replaced it. In another, after review and reset, the supporting statement “Your name is Bronwen.” was already in the writer's input. Success here tests retrieval and use of evidence together.

Two scoring limitations were visible on inspection. For “Where do they live?” with two possible referents, 6.1 showed “Which person do you mean?” In all eight such turns 6.2 asked a question naming both candidates, such as “Do you mean Anisa or Casey?” The frozen list missed that phrasing. Similarly, “What do you like about constellations?” stays on topic but adds no qualifying content word. We kept the original scores. Some topic changes genuinely failed. After a switch to a rail journey, 6.2 still asked about thunderstorms.

## A note on model selection

The first 6.2 checkpoint was tested before trying weights interpolated with 6.1. Its losses on the established test motivated this second experiment. Development results selected 60% of the update (`7ddd27a2b6a7`). The repeated evaluation is exploratory, including the challenge frozen for the first attempt. A future confirmatory comparison needs a fresh holdout. The original 6.1 conversation traces and challenge cases were reused across the two evaluations.

## Input overlap

`overlap.py` rebuilds 170,516 training and 3,361 development pairs from the 6.2 recipe. It checks the entire input sequence including turn markers, then uses the earlier normalisation to look for near duplicates. There were 167,435 distinct training inputs and 3,336 distinct development inputs with no exact cross-split matches. This audit covers the latest adaptation only. Repeated input patterns, shared names, individual sentences and earlier pretraining are outside the scope of the check.

No exact matches occurred in 4,800 main, 9,400 control, 48 stress or 32 open requests, or in either arm of the 114 app and 90 pilot turns. The reverse run reorders the main inputs. After normalising case, spacing and punctuation, only the opening “Hey hey” matched. Excluding that entire dialogue, the topic cue counts are 16/29 vs 22/29 and the greeting counts are 3/9 vs 4/9.

## Initial adaptation

The initial writer (`5588896fc2af`) reached 414/500 strict D pairs, 65/75 multi-step reset pairs and 782/1,000 verbatim factual replies. Its controller reached 500/500 checked pairs, including corrections. A, B and C achieved 133, 155 and 327 raw pairs. No prompt changed when replaying the new controller in the 4,880 main, stress and open cases. Checked wording changed in 8 stress and 4 open cases. Strict raw D fell 14 points from 6.1 (95% paired interval −17.2 to −10.8), with 75 losses and five gains. The sampled multi-step score fell from 203 to 168/225. CPU and WebAssembly matched on 96/96 greedy replies.

On the direct writer pilot, 24/30 answers matched exactly with all three correct in 5/10 groups. In the app challenge, the raw model instead solved 29/36 three-person turns and all three in 5/12 groups. Its other raw counts were 8/8 visible, 8/8 saved, 7/8 single referent, 0/8 ambiguous, 14/16 corrections and 7, 1 and 8 out of 10 on the three social cues. The checked app passed all 76 unambiguous factual turns. The ambiguity grader missed all eight new clarifications because they name both alternatives.
