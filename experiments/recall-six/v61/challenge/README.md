# Recall 6.1 conversational challenge

This report preserves the initial `f35a9d3b…` checkpoint. The [refinement comparison](fresh/README.md) covers the subsequently selected `cbdb9bec…` writer, including all 100 repeated probes. The selected writer passed 18/20 strict factual pairs, with 21/24 social cues.

These 100 probes are a separate local check of the whole chat system in D mode. They compare Recall 6 and 6.1 with their own packed writers, the same CPU WASM decoder, and greedy generation. The main 600-world benchmark measures the writer under a common controller. Here each version also uses its own conversation routing. Check `alteredStaticPrompts` in the summary to see how many of the 76 fixed-input rows changed writer token IDs.

## Design

A separate agent wrote the cases without seeing the training material. The fixture, expected answers and automatic rules were hashed before either run. This is a small, purposive synthetic sample. Common expressions can overlap training. The probes have no claim to statistical independence from everyday wording. They are separate from checkpoint selection.

| Probe | Turns per version | What to inspect |
| --- | ---: | --- |
| Greetings | 12 | Lowercase, capitals, punctuation, informal Australian phrasing and an emoji |
| Thanks, farewells, wellbeing | 12 | Replies after another topic, short social turns and asking how things are going |
| Six short chats | 24 | Four turns each, changing topics, carrying a name, listening, suggestions, returning to facts |
| Twenty two-sided factual tests | 40 | Role reversal, temporary details, informal references, yes/no polarity, corrections and saved links |
| Missing or conflicting evidence | 12 | Absent values, an incomplete path, unconfirmed reports, visits, ambiguity and hypothetical claims |

Each scripted row starts from an empty workspace. Approved facts pass through the review and commit APIs before the query. Nothing in the generated reply becomes an approved fact. Live chats feed each writer its own earlier raw replies while scripted rows fix both halves of earlier dialogue. The saved memory in these six live chats is empty throughout. Inputs and replies are capped at 160 tokens and 96 choices respectively. The trainer never receives these review answers as labels.

## Reading the scores

- `socialMarker` indicates a broad lexical cue associated with a greeting, thanks, goodbye or wellbeing. A friendly paraphrase can miss the pattern. An incoherent sentence can contain a matching word. `socialRoute` records creative routing. Neither is a naturalness grade.
- `pairs.raw` requires both generated replies to give an exact short answer or the listed full statement. It rejects additional text, contractions outside the fixed forms, and even valid paraphrases. `rawWord` measures only the presence of the target word. It can give credit for an incorrect claim or a denial. These are distinct diagnostics.
- `pairs.checked` also requires an evidence-verified matching value and an exact checked form. The value can be correct even when the wording is outside the accepted forms. `verifiedWriter` counts verbatim writer acceptance on individual factual turns. The checked system can use a literal rendering instead.
- On requests lacking evidence, `rawCaution` is a surface proxy. `checkedBlocked` counts unverified unknown or clarification states. `unsupportedVerification` counts an erroneous verification. A block can still ask a poorly phrased question.
- Each version’s 100 raw replies are shuffled into one 200-row blind file. No human scores have been assigned. Use the private key only after completing ratings on a separate copy. The rubric in `freeze.json` scores naturalness, conversational fit and grounded meaning separately. Manually inspect any claim about fluency.

## Reproduction

From the site repository, using Node 22.12+ and local assets, select a fresh output directory. There is no network or Python dependency.

```powershell
$out = "checks/recall61-independent"
node experiments/recall-six/v61/challenge/run.mjs freeze $out
node experiments/recall-six/v61/challenge/run.mjs base $out
node experiments/recall-six/v61/challenge/run.mjs trained $out
node experiments/recall-six/v61/challenge/run.mjs report $out
node experiments/recall-six/v61/challenge/verify.mjs $out
```

A repeated run in the same directory is rejected to protect the freeze. Keep annotations outside it. The local evidence directory is `../recall61-work/challenge` relative to the site repository.

- `cases.jsonl`, `freeze.json` and the per-arm contract files record examples, hashes, model fingerprints, seed and criteria.
- `base.jsonl` and `trained.jsonl` hold exact prompts, token IDs, evidence, raw replies and display provenance. `grades.jsonl` and `results.json` hold per-side checks and grouped counts.
- `blind.jsonl` contains pending reviews. Keep `private-key.jsonl` away from reviewers.

## Results from the local run

All 200 CPU WASM generations completed with nonempty text on Node 24.19.0. All 76 fixed inputs had identical writer prompt IDs across arms. The other 24 turns were in live conversations.

| Check | Recall 6 | Recall 6.1 |
| --- | ---: | ---: |
| Greeting cue | 4/12 | 10/12 |
| Thanks, goodbye and wellbeing cues | 1/12 | 11/12 |
| All social cues | 5/24 | 21/24 |
| Raw strict factual pairs | 0/20 | 17/20 |
| Raw factual pairs containing the expected word on both sides | 9/20 | 18/20 |
| Checked strict factual pairs | 19/20 | 19/20 |
| Factual turns accepted verbatim by the checker | 0/40 | 34/40 |
| Raw caution cue for missing evidence | 2/12 | 5/12 |
| Missing evidence blocked or clarified | 12/12 | 12/12 |

The raw exact test understates the baseline's semantic accuracy. For example, “It is in Bendigo.” conveys the intended city but fails the exact format. The trained writer passed 3/4 visible pairs, 4/4 informal pairs, 2/4 boolean pairs, 4/4 approved corrections and 4/4 saved chains. Both versions missed the checker’s informal “So where’s Tess based these days?” test. The new writer answered both versions of this question correctly using history alone, while the checker declined to verify them. The checker caught errors involving a loaned easel, “ruled out” and “still”.

**Examples from the traces.** The raw 6.1 answer to “hey” was “Hey there! How’s your day going?” The reply to “thanks heaps!!” was “You’re welcome!” One four-turn conversation moved from a greeting to a rough afternoon, a request to listen and a thank-you. The replies acknowledged the rough afternoon and the request to listen. Other conversations drifted. Pottery news received an unrelated dinosaur joke. A question about gardening prompted circular advice. These are qualitative spot checks by the reviewing agent. All 200 human ratings remain pending.

**Routing replay.** The original 6.1 run used chat source `44845f8f…` and writer `f35a9d3b…`. A subsequent greeting guard changed the router to `9c6e08e7…`. The final routing replay matched all 100 model input ID sequences and reused their recorded raw outputs. It changed just one display. “G’day mate” initially triggered a missing-day message. The corrected display uses the model’s actual “Hey mate! How’s it going?” Creative routing rose from 22/24 to 23/24 social probes. “how have you been lately?” still produced a conversational draft with an unsupported-fact display. The cue and factual scores above did not change. The initial files stay intact. To validate that exact recorded study, use its archived router hash and rerun the transition check.

```powershell
$recorded = "../recall61-work/challenge"
node experiments/recall-six/v61/challenge/verify.mjs $recorded --original --writer ../recall61-work/training
node experiments/recall-six/v61/challenge/recheck.mjs $recorded --writer ../recall61-work/training
node experiments/recall-six/v61/challenge/verify.mjs ../recall61-work/challenge-refined
```

**Overlap audit.** The optional post-run command `python -B experiments/recall-six/v61/challenge/overlap.py ../recall61-work/challenge` requires the local training environment and practice file. It regenerated the two adaptation data fingerprints in `writer.json`. Exactly one input, “hello”, matched a training token sequence. None matched development inputs. Removing this shared prompt gives 3/11 versus 9/11 on greeting cues and 4/23 versus 20/23 on all social cues. This checks entire input ID sequences only. It does not exclude familiar fragments, near matches, earlier pretraining exposure or template overlap.
