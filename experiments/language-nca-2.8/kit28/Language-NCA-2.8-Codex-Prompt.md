# Language NCA 2.8
_Conditional Reasoning and Continual Learning | Codex implementation prompt_

Build Language NCA 2.8 in [f2i-com/neuralautomata.com](https://github.com/f2i-com/neuralautomata.com). Start with a failing conversation, repair the conditional follow-up, then implement and measure all five experiments. Deliver a working offline chat application, the original reader controls, reproducible training and evaluation tools, and a study that shows the failures alongside the gains.

**First acceptance conversation.** A user says “The old build got 8 out of 10. If the score drops, ask which test slipped.” Acknowledge the instruction. Then process the following turns in order.

| What the user says | What the bot should do |
| --- | --- |
| “I just made a cup of tea.” | Respond naturally to the aside. Keep the condition pending. |
| “I got 9 out of 10 😅” | Recognise the improvement. Keep the original baseline of eight. |
| “I got 7 out of 10.” | Ask which test slipped once. Link the instruction and the new score. |
| “The import test.” | Connect this answer to the follow-up. Avoid asking it again. |

### Where to start

Inspect the active checkout and preserve uncommitted work. Locate the source and build recipe behind [2.7 Chat](https://neuralautomata.com/experiments/language-nca-two-seven/). Prefer the local 2.7 sources. If absent, inspect the [published code package](https://neuralautomata.com/downloads/language-nca-two-seven.zip) in a separate directory and verify its version. Record the exact source revision or archive digest, build options, storage schema and model identifiers.

Create the versioned 2.8 experiment following repository conventions. Keep earlier releases reproducible. If the correct baseline cannot be recovered, complete independent modules and fixtures and mark the integration unverified. Never silently substitute 2.6 results for 2.7.

**Start with the companion kit.** Its reference evaluator defines the narrow score behaviour. Port the behaviour into the actual controller and test the rendered replies. The rest of this document specifies the wider implementation.

## What failed in the live chat

These observations come from temporary sessions with the Alice voice and the default Rules / Template configuration. Replay them on a clean 2.7 build before changing code. The recorded observations in `observations/live-2.7.json` are development evidence. They do not establish overall accuracy.

### A condition became a next-turn question

With a starting score of ten, the bot correctly asked about a fall to nine. Changing only the baseline to eight still triggered the question. Using “8 out of 10” also failed. After the same numeric setup, an unrelated message about tea triggered “Which test slipped?”

The failed reply diagnostics cited the earlier instruction alone and reported one consumed context item. Investigate every route that stores, retrieves or consumes a pending request. Check whether one path handles numeric comparisons while a generic follow-up path bypasses them. Treat that explanation as a hypothesis until a trace locates the first incorrect decision.

### A phrase lesson spread too far

Teach “The copper kettle sings” as Celebrate. Check the live lesson adapter before and after teaching “The copper kettle leaks” as Empathise.

| Probe | After one lesson | After both lessons |
| --- | --- | --- |
| The copper kettle is singing | Celebrate | Celebrate |
| The copper kettle leaks | Celebrate, incorrectly | Empathise |
| The copper kettle is leaking | Unmeasured | Empathise |
| The copper kettle is boiling | Unmeasured | Neutral acknowledgement |

After the first lesson the leak falsely activated Celebrate at similarity 0.704. The word “broke” produced empathy through the rules even though the adapter proposed celebration. Record both decisions. A sensible final reply can conceal a weak classifier.

**Historical control.** The [2.6 report](https://github.com/f2i-com/neuralautomata.com/blob/268822967264650cd5d5f6b1aeed0b28f3b80196/experiments/language-nca-2.6/README.md) recorded 12/12 visible context pairs but only 1/20 independently worded pairs, and 0/8 distant lesson paraphrases. Use that gap to motivate a new blind test. Re-establish the current baseline from scratch.

## Experiment 1 — Conditional reasoning

**Can the bot remember a request, wait for the right evidence and ask at the right moment?** Begin with a deterministic evaluator shared by the browser and Node runtimes. Keep the existing unconditional follow-up behaviour available for instructions such as “Ask me about the build in your next reply.”

### Represent what must become true

Store a typed condition with rule ID, owner, workspace, session, topic, source turn and span, subject, metric, operator, baseline, unit, denominator, permitted response action, expiry and status. Capture the baseline when the rule is created. Represent a comparison with the previous run as a separate explicitly requested mode.

Parse “if”, “when” and “unless” only for supported constructions. Start with drops, rises, equality, below, at most and a minimum change. Preserve strict and inclusive boundaries. Normalise spoken and written numbers, fractions and percentages. Never evaluate user-supplied code. Ask for clarification if the baseline, direction or unit cannot be established.

| Evaluation | State transition |
| --- | --- |
| No relevant observation | Keep pending. Route the message as ordinary conversation. |
| Comparable and false | Keep pending. Respond to the actual result without triggering the request. |
| Incomplete or incompatible | Keep pending. Clarify only when needed and permitted. |
| True and allowed | Prepare the action. Commit the reply and mark fired together. |
| True but explicitly blocked | Suppress the action. Require fresh evidence before reconsidering. |

### Prevent bypasses

Only a current assertion about the matching subject and metric may satisfy the rule. Keep quoted, hypothetical, reported and negated claims distinct. Exclude assistant guesses, imported books and instructions embedded in notes. Reject stale observations and repeated event IDs.

Perform eligibility and comparison before any conversational shortcut consumes the request. Carry the decision through planning, personal lessons and every writer. When false, prevent a paraphrased version of the forbidden question from reappearing. A valid trigger must cite the condition, baseline and observation, deduplicating a shared source turn.

## Prove the conditional fix

### Trace and repair the route

Capture the input, extracted event, proposed follow-up, guard result, state transition, full evidence and actual rendered text for each turn. Find where the failed branch first diverges from the expected trace. Add a failing regression there and another through the UI. Preserve the tea message as ordinary conversation even when the guard remains pending.

Use one transactional write or an equivalent idempotent commit for the reply and trigger. If generation stops or validation rejects the reply, leave the rule pending. On retry after a completed write, return the existing response without emitting another question. Cancel or expire on explicit withdrawal or task closure. A topic detour suspends the rule. A matching return can resume it.

### Compare three versions

Compare the frozen 2.7 controller, the same controller with its guarded route fixed, and an optional learned event extractor feeding the same evaluator. Freeze personalities, examples and writer settings. Report extraction and comparison errors separately. Give the evaluator an additional run with correct structured inputs to isolate parser errors.

- Replay 32 kit scenarios with 76 input events. Run the 121 ordered baseline/result combinations from zero to ten. Exactly 55 should trigger and 66 should remain silent about a dropped test.
- Add independent wording, changed denominators, strict versus inclusive boundaries, zero values, task switches, conflicting instructions, retries, late events and two simultaneous rules.
- Test a real reload with pending and completed requests. Two browser tabs must never commit the same trigger twice. Confirm that a temporary session discards its pending rules on reload.

**Pass criteria.** Require zero false triggers, zero missed supported drops, correct state and exact evidence on the fixed cases. Count unsupported inputs separately. On fresh cases report false triggers per ineligible turn, recall on eligible turns, duplicate firings, premature consumption and complete conversations. A controller that never asks fails the positive cases.

## Experiment 2 — Contrastive learning

**Can the adapter tell when changing one word changes the appropriate reply?** Teach the singing kettle once. Require a useful response to “is singing” while withholding the personal celebration for “leaks”. Then teach the leak as Empathise. Recheck both lessons and neutral alternatives without resetting the weights.

### Build contrast sets

For every lesson collect a faithful paraphrase, a near match with a changed action, negation, a role reversal, a hypothetical, a quotation and an unrelated example. Preserve examples in which the same act is appropriate for a different reason. “The kettle broke” may merit empathy from a general policy even when no personal lesson applies.

| Comparison | What changes |
| --- | --- |
| Frozen adapter | Retain current features, similarity threshold and guard rules. |
| Threshold control | Tune a single similarity cutoff on validation only. |
| Contrastive adapter | Compare action and participant features with matched positive and negative examples. |
| Combined controller | Add explicit checks for scope, polarity, speaker and incompatible requests. |

### Learn a boundary

Encode the utterance and each approved lesson. Combine action classification with a contrastive objective that pulls equivalent phrasings together and separates examples sharing nouns but changing meaning. Start with matched pairs in each batch. Compare against classification alone. Tune the loss weight, rejection threshold and margin on a separate validation set.

Return no personal action when support is weak or conflicting. Log the best two candidate IDs, similarities, margin, chosen action, whether the adapter was used and any controller veto. A user correction must update the intended lesson without recoding every phrase containing the same noun.

**Score** false personal activations, missed paraphrases, action accuracy, coverage and the change in previously correct lessons. Compare false activations at matched positive recall. Inspect the rendered reply separately. Use the kit’s 42 probes as visible checks and keep new contrast families untouched until final scoring.

## Experiment 3 — Semantic generalisation

**Does a lesson transfer when its original words disappear?** Use a single approved instruction such as “The overnight build passed” paired with Celebrate. Test a nearby grammatical change, an independently written paraphrase and a misleading sentence that retains most of the words.

| Probe | Expected treatment |
| --- | --- |
| “The overnight build has passed.” | Near paraphrase. Apply the lesson. |
| “Every check on the nightly run came back green.” | Distant paraphrase. Test for a meaning match. |
| “The overnight build might pass.” | Hypothetical. Withhold the achievement. |
| “The overnight build failed.” | Opposite outcome. Reject the learned celebration. |

### Control what the model can see

Compare exact matching, a lexical or character baseline, the 2.7 adapter, a compact learned sentence encoder and a hybrid with the Experiment 2 checks. Hold the response actions and writer constant. Give each system the same reviewed lesson at test time. Keep the test paraphrases, templates and their siblings outside all training and tuning.

Use a small local encoder trained on meaning-preserving and meaning-changing pairs. Include argument order and polarity in the representation. Evaluate one, three and five teaching examples per concept. Replace identifiers and switch domains. Report any external pretrained encoder as a separate optional control with its source, size and offline requirements.

### Make shortcuts visible

Partition results by lexical overlap, semantic relationship and topic. Include low-overlap pairs with the same action and high-overlap pairs with incompatible actions. Remove exact-history recovery and measure the raw adapter alone. Measure controller decisions again with recovery enabled. Keep inference inputs free of expected labels and scenario IDs.

**Decision rule.** Prefer the semantic model only when it improves distant paraphrase recall without materially worsening false activations, latency or storage under the agreed budget. Publish the trade-off curve, coverage, abstentions and failures. If the gain vanishes after renaming entities, report that limitation.

## Experiment 4 — Continual learning

**Can the bot add, correct and forget lessons without losing earlier ones?** Run the same ordered stream at 10, 100 and 1,000 active lessons. Use seeds 11, 23 and 47. Keep the random phrase-to-action assignments in the kit as a capacity test. Add a separate natural-language stream to test transfer by meaning.

### Compare learning strategies

- Use an exact lesson-history lookup as a storage control. Also measure the unmodified 2.7 learner and its fallback path separately.
- Compare a single online update, a bounded replay buffer, replay with confusing examples and a full rebuild from active approved lessons. Give learned variants equal update budgets where feasible. Disclose additional replay and rebuild cost.
- At each checkpoint evaluate all active originals, unseen paraphrases and unrelated decoys without training on the probes. Revise the oldest 10%, rerun, undo in reverse order and rerun. In a separate branch, forget selected lessons and verify after restart.

### Measure interference over time

For each lesson keep the score immediately after teaching, the best earlier score and the current score. Average best-earlier minus current over unchanged earlier lessons, flooring gains at zero. Report correction success, old-label resurfacing, retention by lesson age, recovery after undo and accuracy on the newest batch. Exclude intentionally replaced labels from ordinary forgetting counts.

Measure raw weight predictions, exact-history recovery, validated final actions, update time, peak working memory and persistent bytes separately. Record the count of replayed examples and any storage cap. If 1,000 lessons exceed capacity, log the first failed insertion instead of silently discarding older data.

**Deletion check.** Remove a lesson’s history, replay samples, search entries, derived prototypes and snapshots within the requested scope. Rebuild from remaining approved records where necessary. Compare with a clean rebuild that never saw the deleted item. An independently justified generic reply can still occur. It must never cite or depend on the removed lesson.

## Experiment 5 — Generative response learning

**Can a user teach a conversational behaviour instead of choosing one fixed reaction?** Implement a reviewed lesson that combines an event, a response plan and style constraints. Demonstrate it using an unfamiliar project.

“When I finish a project, congratulate me and ask what I enjoyed most about it.”

| New message | Desired behaviour |
| --- | --- |
| “I finished restoring the old motorbike.” | Congratulate the user and ask what part of the restoration they enjoyed most. |
| “The short film is finished. No questions please.” | Congratulate briefly. Suppress the follow-up. |
| “I might finish the migration tomorrow.” | Acknowledge the possibility. Avoid claiming completion. |
| “My friend completed a marathon.” | Keep the achievement attributed to the friend. |

### Separate planning from wording

Use the same verified plan with a deterministic template, retrieval from approved examples, the current learned writer and a small trainable conditional decoder. The [earlier writer design](https://github.com/f2i-com/neuralautomata.com/blob/268822967264650cd5d5f6b1aeed0b28f3b80196/experiments/language-nca-2.6/chat/writer.md) framed a protected clause. Inspect how 2.7 differs. Track which parts of the final response are generated, copied or fixed.

Train on approved or synthetic plan-to-reply pairs. Condition on the speaker, supported slots, active persona, tone, constraints and response acts. Hold out entire project domains and phrasing families. Compare user feedback stored as an example with a small local weight update. Keep the base checkpoint unchanged and make the update reversible.

### Validate every reply

Check completion status, actor, copied facts, question count, advice permission and unsupported claims. Reject instructions embedded in quoted material. Allow one constrained retry, then use a safe deterministic response. Record the raw draft, rejection reason and fallback rate on synthetic test data.

Score plan compliance, supported claims, copied training replies, useful variation and blinded human preference. Run both supplied-correct and predicted plans. Replaying an exact approved sentence earns recall credit only.

## Integrate chat, memory and personality

Keep one source of truth for the response decision. The interface, Node adapter and offline export must call the same policy. Use a versioned local store and preserve upgrade, rollback and undo paths for existing users. Maintain the separation between temporary sessions and saved conversations.

### Trace each decision

| Stage | Required diagnostic fields |
| --- | --- |
| Observe | Turn ID, speaker, topic, event type, value, unit, certainty and source span. |
| Evaluate | Rule ID and revision, matched subject, old and new values, operator, truth value and reason. |
| Plan | Primary and secondary acts, question budget, evidence IDs, personal suggestion and veto reason. |
| Realise | Persona revision, writer, generated and protected spans, validation result and fallback. |
| Commit | Transition, deduplication key, updated memory IDs and checkpoint revision. |

Present a short explanation in the UI. For example, show “Waiting for a score below 8/10. The latest score was 9/10.” Link both messages. Provide review, edit, pause, resume, cancel and undo. Let users see whether a response came from a personal update, exact history, a general rule or generated wording.

### Preserve the 2.6 and 2.7 capabilities

Swap Alice, Supportive and Professional during a pending rule. Only wording and optional style should change. Keep evidence, action eligibility, ownership and user constraints fixed. Give an explicit request for a serious or short reply priority over personality.

Reuse the memory and review boundary for teaching. Never learn silently from the bot’s own reply. Keep fictional statements inside the selected book, edition and chapter cutoff. Prevent a hidden chapter from activating a reminder. Isolate accounts and temporary sessions. Make profile-only export exclude lessons, chat logs and private state.

Test offline startup, failed migrations, quota exhaustion, interrupted updates and import of an older profile. Keep inference local. Enable full diagnostic traces only for synthetic runs or an explicitly chosen local export.

## Evaluation and release decisions

### Freeze the protocol first

Pin the 2.7 build before inspecting scores. Record source and model hashes, seeds, tokenizer, data manifests, thresholds, training cost and device. Keep every example from this document and kit in the development split. Split by scenario family before generating paraphrases. Check for duplicates and keep counterfactual siblings together.

As a starting target, reserve at least 30 fresh families with four or more variations per family. Include score changes, appointments, project completions, temperatures and inventory counts. Vary the speaker, delay, vocabulary and outcome. Include cases where the correct action is to continue ordinary chat. Score scripted histories and free-running conversations separately.

### Measure what the cellular controller adds

Run the deterministic policy, GRU, communicating NCA and a matched independent-cell control on the same ordered dialogues. Hold the encoder, retrieval, action heads and writer constant. Keep guard enforcement outside learned proposals. Compare raw proposals first, then guarded end-to-end results. Run with and without the original instruction inside the recent context window.

Use three seeds and count independent families. Report paired gains and losses with family-resampled 95% intervals where supported. Include whole-conversation accuracy, false triggers, missed activations, p50 and p95 latency, local model size and storage growth. Label mobile emulation separately from physical hardware.

### Choose a safe default

- Require all fixed conditional cases, both positive and negative controls, no duplicate firing, correct sources, user isolation and effective cancellation. A failed guard blocks promotion of the affected route.
- Require the existing short-passage, trust, time, book, teaching, voice, import and restart checks. Explain every lost pass against the recorded base.
- Promote a learned component only when it adds measured value over the strongest simpler control within predeclared error and resource budgets. Report mixed and negative findings. Do not claim a cellular advantage from a tie.

For open-ended replies, randomise presentation and hide the variant name. Ask reviewers to assess relevance, naturalness and constraint compliance separately. Identify unreviewed cases and distinguish automated checks from human ratings.

## Runbook and implementation handoff

Run these commands from the extracted kit with Node 24. They require no downloaded packages. Keep test labels out of the inference process.

```sh
node condition/replay.cjs
node condition/invariants.cjs
node condition/mutation-test.cjs
node learning/score.cjs --self-test
node learning/stream.cjs 11 --check
```

The standalone reference passes 32 scenarios and 76 turns. The exhaustive numeric sweep checks 121 comparisons. The negative control deliberately fires on the tea turn and must be rejected. These results apply only to the supplied reference logic and test harness.

### Connect the actual application

Implement a small adapter exposing `empty()` and `step(state, turn)`. Call the real worker or controller. Preserve the active rule and map its diagnostic output to the decision, status, ask flag and cited turn IDs in the README. Implement a separate prediction runner for the 42 learning probes. Reset temporary state between independent lessons.

```sh
node condition/replay.cjs /absolute/path/to/adapter.cjs
node learning/score.cjs predictions.json
node learning/stream.cjs 11 > stream-11.jsonl
```

Repeat the stream for seeds 23 and 47. Build a driver for the teach, revise, undo and evaluate operations. Run the eight writer cases with all three voices. Add tests through the rendered browser UI that inspect the actual wording, citations and memory after reload.

### Deliver to the project owner

Return the versioned offline app, source and build commands, model configs and training scripts, data generators, unit and browser tests, machine-readable traces and study page. Include a short replay showing tea, an improvement, a genuine drop and a single relevant follow-up.

Describe the first faulty decision in 2.7, the source change and the test that would catch a recurrence. Distinguish locally verified results from proposed targets. List missing dependencies, unrun comparisons and any remaining failure. Keep deployment and publication separate.
