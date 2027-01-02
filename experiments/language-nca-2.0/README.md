# Language NCA 2.0

[Open the offline reader](viewer/Language%20NCA%202.0.html) · [Study](study.html) · [Independent stories](INDEPENDENT.md) · [Method](METHOD.md) · [Reproduction](REPRODUCE.md)

Read a story, ask a question and select a reply to see exactly which sentences it used. The offline file includes one frozen model, a WebAssembly worker and the SoftN XDB adapter. It works from a local file without a server. Use fictional text for experiments. Reviewed records may remain in the browser as plaintext.

![A reader asks about Sarah and her cat. The selected answer highlights the three links from ownership to the move.](viewer/preview.png)

## Try a conversation

1. Select **Read**. Ask “Where does Sarah live now?” and then “What about her cat?” Select the second answer to follow the evidence for Gosford.
2. Select **Edit**, replace Gosford with Hobart, then **Read & replay**. Compare the answers. Remove “Midnight moved with her.” and replay again. Ownership alone cannot tell us where the cat went.
3. Start a new passage with “Orla trusts Vera. Vera lives in Sydney.” Ask “Who does Orla trust?” and “And where does she live?” Try “Which city does the person Orla trusts want to visit?” Add “Vera wants to visit Hobart.” Compare the home and the proposed trip.
4. The settings beside **Saved** switch the reader, cellular update count and reply mode. **Inspect** distinguishes extracted records, admitted evidence, predicted relations, the raw draft and any display correction. **Review facts** requires a deliberate selection and confirmation. Quoted instructions, questions and generated text cannot approve a write.

## What worked

All 12 main runs finished. The 5M model met the development criteria and fits in a 7.24 MB standalone file at INT8. The graph reader and deterministic wording are the defaults. The model recognises signals in local text, filters proposed facts and selects a two-token response frame. Application code does most of the parsing, copying, reference tracking, traversal and rendering. This is a constrained passage reader.

The strict test averages three matched seeds, each with 1,000 generated worlds. The five skill scores carry equal weight. False assertions use factual replies as the denominator. Complete dialogue means every required turn passed. Browser costs use seed 11 with INT8 in the Chromium source worker. The standalone timings appear separately in the study.

| Size | Fact sets | Context | Pairs | Proof | Raw reply | Mean | Dialogue | False assertions | Offline MB | p95 ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 5M | 55.78% | 85.10% | 80.86% | 87.51% | 86.94% | 79.24% | 9.90% | 2.82% | 7.24 | 8.9 |
| 10M | 53.50% | 85.10% | 83.14% | 88.51% | 87.94% | 79.64% | 20.93% | 2.78% | 13.96 | 12.9 |
| 25M | 52.57% | 85.09% | 80.68% | 87.30% | 86.74% | 78.47% | 0.93% | 2.83% | 34.07 | 34.6 |
| 50M | 50.62% | 85.10% | 69.36% | 80.56% | 79.99% | 73.12% | 0.00% | 3.00% | 67.43 | 85.4 |

The chosen 5M seed 11 offline weights scored **78.38%** on the same strict five-skill metric when unpacked and evaluated with PyTorch and Node. Only **2 of 2,000** generated dialogues passed every turn for that seed. For long conversations the 10M alternative merits attention, even though the smaller size passed the original choice rule.

## What failed

The independent check matters most. On 50 separately authored synthetic stories the actual 5M browser worker passed **94 of 332 turns** under the stricter check. The rules alone passed **128**. Neither system consistently understood unfamiliar writing. The worker completed **0 of 50** conversations. Clarification options were not annotated in that panel, so these rates may still overstate success.

For “Who is trusted by the person Finn trusts?” the reader stopped at “Finn trusts Luca.” It needed to follow Luca’s trust to Nell. Larger training runs would leave the same rule-based planner in place. The next experiment should teach direction and attachment on paraphrased paths, keep competing interpretations when a fact gets filtered out, and score missing antecedents explicitly on a fresh panel.

See [the independent analysis](INDEPENDENT.md), [reader controls](READER.md), [data and XDB](DATA.md), [precision checks](PARITY.md) and [the study records](results/summary.json). The two anonymous reading forms in `review/` are ready. Human ratings and physical phone measurements are pending.
