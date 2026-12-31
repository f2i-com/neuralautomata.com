# Which facts survive a new chat?

Open [Story](https://neuralautomata.com/experiments/recall-conversation/?mode=story) or choose Story inside the [SoftN app](https://neuralautomata.com/softn/#recall-conversation). Chat and Story share the same approved records. Use fictional details. The demo has no cloud inference or training calls.

## Try a correction

1. Read the four suggestions. Deselect any fact to omit it, or **Save 4 facts** to approve the example. Ask where Mira lives. Compare the two drafts.
2. Choose **Try a correction**. An earlier record says Perth, so the new suggestion starts unselected. Select Darwin, save and ask again. The chat still contains both cities.
3. **Earlier value** routes Perth into the writer without changing the saved record. A fresh read catches the mismatch. **Hide fact** omits the lookup. **Current** restores the normal path. The attention table shows how the network distributes weight between the recent statements, the supplied record and the question. Attention is a diagnostic. High weight on a clue cannot prove that clue determined the answer.
4. Choose **New chat** and ask again. Compare the two drafts. Reload and repeat. Only the approved records persist in local storage. This applies separately to the Zipp and SoftN versions. The app reports session-only operation if local storage fails.
5. **Forget saved facts** clears the Story board after confirmation. Starting on an empty board, choose **Long story**. Review all three pages and approve the 14 statements. The writer sees the final 12 statements. The map can still retrieve the first city.

## Three stages

**Read the story.** A [recurrent language model](../recurrent/README.md) trained on 50,000 synthetic episodes reads short statements in sequence. Its input is the recent list of approved statements, formatted as English with local name and value slots. It recomputes the GRU state on each question. A learned attention layer pools information across sentence boundaries. The same network generates both drafts one token at a time. It learned a narrow factual answer form and an unknown response. It has no general conversation training. The separate **Write** board remains available for fitting a smaller model to your own sentences.

**Learn a fact.** A [bounded English parser](../prose/README.md) recognises six relations. Review the source and inferred subject on each card, especially after pronouns. The parser skips unsupported sentences and exposes its omissions. A user must approve the selection. The board rejects a batch with two values for one key. Only approved updates enter the recent story or the memory grid. Corrections leave older evidence in the temporary 12-item context until it rolls off or the chat is cleared. The [map](../memory/README.md) learns placement online and holds up to 64 distinct person-field pairs. The app saves that map, including its prototypes, labels and current values, to the device. It does not persist the input passage, attention, historical values or generated text.

**Look up and check.** The Zipp page computes dot products between the query and 256 cell prototypes with a prepared matrix multiplication. The offline and SoftN editions use direct distances. The grid checks the exact key and current generation after ranking. JavaScript runs the same GRU on each platform. A second read checks the supplied record and validates the entire generated statement against the approved name, field and value. A malformed draft with a valid lookup falls back to the literal record. Missing, unrelated or stale inputs trigger a request for confirmation. This safeguard relies on the underlying store being current. It cannot detect a false approved fact, a misinterpreted question or an outdated store. Unchecked drafts appear only in the labelled comparison. Generated text never writes facts back automatically.

## Paired evaluation

[View the results](https://neuralautomata.com/experiments/recall-conversation/study.html) · [Recorded trials](results.json) · [Generator and scorer](benchmark.mjs)

We generated 72 worlds. Each world targets one of six fields and uses one of three held-out wording schedules. A scripted reviewer approves canonical statements in order. Each world contributes nine trials. The questions use known types. The name and value slots allow copying new labels without learning their meanings. We score an answer only if its value and entire statement match. An unknown person requires the learned unknown response or a checked clarification. A request for confirmation on a known fact counts as waiting, never as a correct answer. The third column shows the neural output before checking.

| Condition | Chat alone correct | Writer with test input correct | Checked correct | Checked requests for confirmation |
|---|---:|---:|---:|---:|
| Six statements | 71 | 72 | 72 | 0 |
| Twelve statements | 72 | 72 | 72 | 0 |
| First clue outside the last twelve of eighteen | 0 | 72 | 72 | 0 |
| Corrected value | 30 | 72 | 72 | 0 |
| Reopened after a correction | 0 | 72 | 72 | 0 |
| Unknown person | 72 | 72 | 72 | 72 |
| Corrected, lookup omitted | 30 | 30 | 0 | 72 |
| Corrected, old value supplied | 30 | 0 | 0 | 72 |
| Corrected, another person supplied | 30 | 29 | 0 | 72 |

The question stayed identical before and after correction. The unassisted writer answered both sides correctly in 29 of 72 worlds. With an accurate record it did so in all 72. The checker withheld all 216 faulty lookups, including some correct drafts. This design trades availability for consistency. Faults were injected into the writer input. We did not corrupt the reference record used by the checker.

The [independently authored prose check](challenge.mjs) used twelve positive passage-question pairs and twelve unsupported or ambiguous pairs. Ten positives matched the complete expected fact list and question. Both misses were omitted suggestions. All twelve negatives were rejected as intended. These fixtures are small, synthetic and correlated within each world. Neither test measures open-domain comprehension.

## Repeat the checks

From the project root, run the following commands.

```sh
node recurrent/check.mjs
node prose/test.mjs
node story/test.mjs
node story/benchmark.mjs
```

Use `node story/test.mjs --zipp` in the full site checkout for the two Zipp backends. The benchmark compares each answer with the archived trace. It prints fresh timing measurements separately. The JSON records median per-call JavaScript inference and lookup times on one machine and the UTF-8 byte count of one serialised six-key map after correction. The reported weight file size includes JavaScript source formatting. These measurements exclude the UI and are not estimates of total browser RAM. Use `--write` on the benchmark only to replace the archived trial data in a separate copy.

The previous seven-reader benchmark was also rerun from a fresh training run with the existing seed and 4,500 steps. All 20,160 reader paths and 56,645 intermediate predictions or stops matched the archive, including prior errors. Three development checkpoints differed slightly. The final checkpoint scored 3,840/3,840. These are replications of existing evaluations and distinct from the new 648 Story trials.
