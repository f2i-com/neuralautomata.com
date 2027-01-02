# Local reply writer

The default template and the optional retrieval writer share the rule controller. Retrieval picks a reviewed line by dialogue act and subtype. Both preserve the requested answer and source references. The third option is a small autoregressive surface writer. It learns how to frame a supported statement or question. The factual wording comes from the controller.

## What the learned model sees

The decoder receives the response action, the profile's nine traits in `ChatProfiles.order`, question and advice constraints, tone and length flags, a slot flag and speaker indicators for up to two preceding turns plus the current user and assistant. It receives no names, source passages, numerical results or personal records. The controller supplies an immutable clause at rendering time. The network predicts word tokens, one clause placeholder and an end marker.

A 40-unit recurrent layer with a tanh activation updates after each token. Training uses teacher forcing and token cross-entropy with a 0.1 penalty on squared deviation from one expected clause and 0.1 weight on the auxiliary response-action loss. The training graph has 8,637 parameters. The browser omits the auxiliary head and receives 8,145 parameters in a 164,644-byte JavaScript file.

The generator in [train_writer.py](train_writer.py) created 10,000 examples and 1,200 validation examples from synthetic role sequences, style vectors, constraints and a finite set of approved sentence patterns. The validation examples draw from the same patterns. No user message, personal profile or imported book went into training. Each of the three CPU runs used 14 epochs and 386,484 target tokens. Development scores count exactly reproduced target frames. Their interpretation is limited to this synthetic framing task.

| Seed | Exact frames | CPU seconds |
| --- | ---: | ---: |
| 11 | 1,031 / 1,200 | 1.924 |
| 23 | 1,026 / 1,200 | 1.969 |
| 47 | 1,035 / 1,200 | 1.983 |

Seed 47 won on validation. The JavaScript decoder uses greedy decoding. It rejects missing or repeated slots, unsupported or incompatible actions, question-budget violations, unsuitable style and disallowed emoji. A rejected draft falls back directly to the controller's original reply. Rejected text appears only in evaluation traces. Repeating greedy decoding would reproduce the same draft.

## Recorded checks

The [writer traces](results/writer.json) replay the **same 24 visible development cases** under each of three profiles. The three voices are repeated measurements. Structured checks cover the plan, extracted values, evidence positions and actual question count. All four paths retained 24/24 per profile and all 12 pairs. A separate automated wording check gave the following results.

| Profile | Template | Retrieval | Learned draft | Learned final | Fallbacks |
| --- | ---: | ---: | ---: | ---: | ---: |
| Alice | 24 | 24 | 22 | 22 | 0 |
| Supportive | 24 | 24 | 22 | 22 | 4 |
| Professional | 24 | 24 | 24 | 24 | 0 |

All 72 drafts contained one clause. The four Supportive fallbacks removed an awkward capitalized question after a comma. Four wording checks missed correct subject clauses because a generated “Sure.” or “Of course.” came first. Repetition of these prefaces is a weakness. An additional two fixed plans per voice tested a correction with and without a location change. The checks preserved all six supplied values and rejected 30 altered drafts. These automated checks cannot evaluate naturalness or general conversational ability. No human ratings were collected.

## Reproduction

Run from the experiment directory with Node 24. Training requires Python and PyTorch. The smoke run leaves the selected weights unchanged. The full run replaces the checkpoint and training report. Timings vary by host.

```sh
node --test chat/controller-test.cjs
node chat/dialogue/run.cjs --verify
node chat/dialogue/score.cjs --self-test
node chat/dialogue/score.cjs chat/dialogue/predictions.json
node chat/writer-test.cjs --verify
python -B chat/train_writer.py --smoke
python -B chat/train_writer.py
```

The last-message control is in [last.json](dialogue/last.json). Passing that path to the scorer intentionally returns a failing exit status. It produced 8/24 correct decisions and 0/12 complete pairs. The contextual default passed 24/24 decisions and 12/12 pairs. The test inputs, labels and [profile schema](dialogue/personas/schema.json) came from the supplied 2.6 kit. The runner passes only the history and message into inference and reattaches IDs afterward.
