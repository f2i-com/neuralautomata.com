# Teaching a response to a finished project

## Try it

Send “When I finish a project, congratulate me and ask what I enjoyed most about it.” Choose **Approve response** in Memory. With Alice, try “I finished restoring the old motorbike.” A two-part answer should mention the work and ask which part you enjoyed. The approved question is an explicit instruction, so the Professional voice can ask it too. “The short film is finished. No questions please.” should receive only congratulations.

In Experiment settings, select **Project decoder** as the writer. To teach a phrasing, choose **Use this wording** on the first template answer. Repeat the motorbike sentence with the decoder. Try **Undo wording** and repeat. The [browser check](browser.json) recorded three stages in a real offline Chromium tab. The decoder first asked “What did you enjoy most about restoring the old motorbike?” After the approval it used “Which part did you enjoy most?” Undo restored the original question. Reload preserved the approved behaviour. Removing the response hid its feedback controls.

## What changed

The reader separates the actor, event, project, question budget and response style. A direct personal completion supports congratulations. Quotation, possibility, explicit denial, another person’s project and a request to vent take different paths. The approved behaviour stays optional. Without approval, this component contributes no reply.

The four writers receive the same plan. Each makes a different choice about which words to generate.

- **Template** uses a fixed phrase for the plan and voice.
- **Retrieval** first looks for a reviewed wording with the same voice and plan family. With none, it selects a matching synthetic example.
- **Learned** runs the unchanged 2.7 recurrent writer around a protected clause. Its trainable part chooses an outer cue. The 2.7 writer, words and profiles matched the prior release byte for byte when the experiment was locked.
- **Project decoder** generates words autoregressively with a 48-unit recurrent layer. It receives the speech act, actor category, voice, preference, tone, question permission and grammatical slot type. It emits a sequence that can refer to the project or actor by a placeholder. The renderer copies only the extracted values and adjusts possessives or adds “finishing” where needed. The verified plan supplies the facts.

The new model has **14,049 parameters**. A single-threaded PyTorch CPU run trained 55 epochs on 468 generated rows with seed 2815. It used Adam, cross-entropy and teacher forcing. The six training projects and speaker names differ from the evaluation material. The target grammar is deliberately small. There are thirteen response families with three approved wordings each. The model learned to produce these patterns. The browser also has the patterns for validation and for the simpler controls. The checkpoint file is 135,262 bytes including the wording bank. [Training metadata](training-log.json) and [examples](training.json) are included.

An explicit wording approval stores a family, voice and wording index. Retrieval looks up this key. The decoder replays approvals into a nine-weight softmax head for a response group and voice. An update uses the error at the chosen style and a learning rate of 1.25. It adjusts the preference across related plans, while keeping a separate question and tone feature. The base checkpoint remains unchanged. Undo removes an example and replays the remainder. There is no silent training on generated replies. This is supervised adaptation of a small preference model.

## Measured results

Each utterance was tested separately in Alice, Supportive and Professional. The same outcome held across the three voices and all four writers for the primary comparison. Voice repetitions do not provide independent evidence. The project prompts were authored by the implementer after the reader freezes. They are small held-out checks without independent human adjudication.

| Panel | Utterances matching the whole target | Voice runs | Given the correct plan |
| --- | ---: | ---: | ---: |
| Visible kit, both builds | 8/8 | 24/24 | 24/24 |
| First frozen reader, 16 new domains | 23/32 | 69/96 | 96/96 |
| Revised reader, same 32 reused | 26/32 | 78/96 | 96/96 |
| Revised reader, 6 further domains | 11/12 | 33/36 | 36/36 |

A match requires the intended action, actor, completion state, constraints, question count, required project or actor text and supported wording. An appropriate neutral sentence can fail if the parser inferred the wrong status. Supplied plans bypass the parser and pass the intended structure directly to each writer. Separate traces record the application’s own predicted plans. The [first comparison](summary.json) preserves the baseline and [release comparison](release.json) records the subsequent run. Both use the browser’s actual policy for predicted plans.

In the first test the reader treated “Just” as a name in “Just wrapped up the dungeon expansion!” It also mistook the later negation in “I finished the sash. It didn’t fit, and I just need to vent.” for a denial of completion. The revised reader handles sentence-initial adverbs, recognises a later request to vent and distinguishes planning. The six remaining misses on reuse include multiword names or roles and unusual clause order. The final miss was “The conservation grant is in the bag. I finished the proposal.” The parser inspected the first sentence and missed the achievement in the second. The chat answered “Got it.” in Alice’s decoder voice. This approach still relies on English surface patterns. A passive construction such as “The short film is finished” assumes an implicit personal project in this narrow context.

### Wording and errors

Every writer’s responses passed its plan-level checks on the unmodified panels. That does not validate an incorrect input plan. A separate automated source check passed 90/96 for the original panel and 36/36 on the final one. It checks completion, actor and copied values against the authored reference. It cannot detect every unsupported implication. The final panel produced 36 different rendered strings across 12 prompts and three voices per writer. All templates, retrievals and neural drafts reused the training grammar. In the final panel 18/36 raw surface strings from the decoder, retrieval and template were identical to training replies. The older writer matched 8/36 as its outer cue changes some outputs. Distinct strings can arise from pronouns, project names and voice. No benefit in human preference or novelty follows from these counts.

The validator rejects an unfinished draft, excess questions, unsolicited advice, incorrect tone, disallowed wording and changes to protected slots. It permits one constrained retry and then a checked deterministic fallback. None of the four writers needed retries or fallbacks on the recorded clean panels. Synthetic corruptions of the claim, actor, completion, advice and question count exercised rejection. Persistent draft corruption also exercised fallback. Browser diagnostics record the source of each span and the rejection reason. Only the synthetic study logs rejected text.

The [timing run](timing.json) measured writer generation over supplied plans in Node 24 on CPU. The decoder took about 0.042 ms median and 0.071 ms p95. Template took about 0.002 ms median and 0.003 ms p95. Each writer had 768 samples after warm-up. These measurements exclude parsing, persistence and rendering. Both retrieval and the adaptive head reused the same approved style on a new project. Only the head transferred it to the no-question condition in the controlled feedback example. The other voice stayed unchanged and undo restored the previous wording. See the feedback section in [the first run](summary.json). These controls support keeping the template as default.

### Anonymous review

[Open the review](review.html) to compare the first frozen run’s 120 prompt/voice combinations. They include the visible kit and first 32 additional utterances. Alternative order and conversation order are shuffled with seed 2815. The page hides writer names, merges identical replies and requests separate judgements of relevance, naturalness, compliance and preference. **No human ratings have been collected.** Save the file before closing the offline review. Keep review-key.json away from the reviewer until assessment finishes. The scoring tool counts complete cases only, credits identical chosen texts to every corresponding writer, and reports exclusive preferences separately.

## Reproduction

From the experiment root with Node 24, run the following.

```sh
node --test response/test.cjs
node response/evaluate.cjs --verify
node response/score-review.cjs --self-test
```

To score an exported human review, pass its filename to `node response/score-review.cjs`. Browser checks use `python -B -X utf8 response/browser.py` with Chromium and Playwright. Refit with `python -B -X utf8 response/train.py` using the PyTorch version in the training log. Training regenerates the JS checkpoint and timing log. Use a separate copy when retraining. The frozen verifier expects the original hashes. Running evaluation without `--verify` regenerates traces, the review and device-dependent timings.

[Protocol](PROTOCOL.md), [initial lock](lock.json), [original reader](first-reader.js), [original traces](traces.jsonl), [release traces](release-traces.jsonl) and [final inputs](release-test.cjs) remain separate. The lock checks the initially frozen code under first-reader.js. The evaluation also verifies the updated application reader against its own fixed digest. No evaluation labels enter the app’s prediction interface.
