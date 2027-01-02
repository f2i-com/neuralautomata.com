# Language NCA 2.8 | Codex kit

Read [the implementation prompt](Language-NCA-2.8-Codex-Prompt.md) or open the [Google Doc](https://docs.google.com/document/d/1g46yUKJrhKvLXS_89lfZSjkLAwkhdAQLhN4P6fvteWc/edit?usp=drivesdk). The kit supplies a reference evaluator and test tools for the next implementation. The live 2.7 project was left unchanged. The actual 2.8 controller, training, evaluation and integration remain the job described in the prompt.

## Check the kit

Use Node 24 in this folder. The included scripts use built-in modules. No model files, chat history, API credentials or downloads are needed.

```sh
node condition/replay.cjs
node condition/invariants.cjs
node condition/mutation-test.cjs
node learning/score.cjs --self-test
node learning/stream.cjs 11 --check
```

The first command scores the small reference against 32 named scenarios covering 76 events. The second exhausts 121 pairs of scores from zero to ten, directly and with an interruption. It also retries the event. The third introduces a deliberate false trigger and checks that the runner rejects it. The last two validate fixtures and logic. None of these commands measures the released 2.7 app or an implementation of 2.8.

## Experiment 1 | Conditional reasoning

Read observations/live-2.7.json for the small set of manual browser observations. The two results files under condition refer exclusively to the bundled reference. They must never be presented as product benchmark results.

The reference handles one active score instruction in a host-supplied scope. It accepts the specific old-build instruction and a limited set of current score reports, number words from zero to ten and integer fractions. The comparison uses the original baseline. An implicit scale is permitted for the same point-score test when one denominator is omitted and both numbers fit. Incompatible explicit denominators lead to clarification. It deliberately declines unrecognised reports. Production support for multiple tasks, arbitrary English, updates across tabs, goals, real storage, UI and writer validation belongs in the implementation. The retained ID list in the reference is for short tests only.

For the real application, implement a CommonJS adapter with two functions. Both may return a Promise.

- empty() opens a clean isolated test scope and returns JSON-serialisable state or a handle. Do not include confidential state in output logs.
- step(state, turn) calls the real controller. A turn carries id, role and text, with optional questionsAllowed. Return state, decision, status, ask and evidence. The runner serialises state after every turn. Verify actual browser persistence separately.
- decision is one of armed, ignored, unmet, ask, clarify, cancelled, expired, blocked, inactive or duplicate. The label describes the conditional path only.
- status is none, pending, fired, cancelled or expired. ask is a Boolean indicating emission of the gated follow-up. Ordinary conversation and unit clarification do not count as this follow-up.
- evidence is the ordered array of distinct source turn IDs for the emitted follow-up. In these fixtures it is the instruction followed by the observation. Return an empty array if no gated action fired.

```sh
node condition/replay.cjs /absolute/path/to/adapter.cjs
```

Use only trusted adapters. For independent evaluation, isolate the inference process from expected.json, fixture IDs and test-only metadata. The driver checks the recorded decision and final policy event. Add independent UI checks for a question leaking through the surface writer even when the policy says it stayed silent.

## Experiments 2 and 3 | Contrast and meaning

Run each learning/inputs.json case in a fresh temporary scope with one approved lesson. Pass only the lesson and the probe message to the reader. Keep the ID for output joining only. The expected actions are proposed development targets. Near, distant, opposite and unrelated meanings need independent human checks for the final study.

Create predictions.json as a JSON array of rows with id, personalAction and text. Use the actual personal action if the adapter was used. Use JSON null on rejection or a general rule fallback, even if the final reply happens to express the taught response. Keep raw proposals and exact-history retrieval in separate trace fields. The action vocabulary is celebrate, empathise, acknowledge, greet and close.

```sh
node learning/score.cjs predictions.json
```

The scorer checks use of a specific personal lesson, reports misses and wrong activations per group and rejects incomplete submissions. Missing and duplicate rows are errors. A successful process exit alone does not indicate a perfect model score. Inspect the output counts and read the replies.

## Experiment 4 | Retention, correction and undo

```sh
node learning/stream.cjs 11 > stream-11.jsonl
node learning/stream.cjs 23 > stream-23.jsonl
node learning/stream.cjs 47 > stream-47.jsonl
```

Start fresh for each seed. Each stream has 1,000 unique phrases, 111 revisions, 111 undo operations and nine evaluation checkpoints. Consume each line strictly in order. Teach maps a stable fixture ID to the application's returned lesson ID. Revise changes the action for that lesson. Undo reverses just that revision. At evaluate, freeze the active model and replay every current phrase without teaching again. Compare action and fallback with the target kept by the driver. Phases are original, revised and restored at 10, 100 and 1,000 lessons. Use a separate branch for forgetting and a separate meaningful corpus for transfer. These deliberately arbitrary mappings test capacity.

## Experiment 5 | Generative response learning

Read learning/writer-review.json. Approve the lesson once per clean run and send each message independently. Only the lesson, persona, applicable constraints and input may enter inference. Record the plan, raw text, validated text, protected spans, fallbacks and reviewer judgements. Repeat for three personas. The eight cases are manual probes. The preferred response descriptions are criteria rather than compulsory wording.

## Evidence boundaries

The prior [2.6 report](https://github.com/f2i-com/neuralautomata.com/blob/268822967264650cd5d5f6b1aeed0b28f3b80196/experiments/language-nca-2.6/README.md) is historical context. Use the actual 2.7 build for current measurements and retain its identity. Keep all visible cases out of blind evaluation. Dependencies for the final study, including app sources, model weights and independently held-out data, are outside this archive.
