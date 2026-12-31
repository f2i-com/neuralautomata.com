# Can random mistakes trigger a change of leader?

[Measurements](change-noise.csv) · [Replay](change-noise.mjs) · [Decision rules](trust.mjs) · [Conversation study](change.md)

**Yes.** Give one reporter an 85% chance of being right throughout a session. Early checks signalled a change at least once in **24 of 256 sessions**. Fewer checks did so in **17 of 256**. The rates stayed fixed in every session. A “Lead changed” message tells you that recent replies favoured a different source. It cannot establish that the source has become more reliable.

## What happened in 48 disagreements?

Each row covers 256 sessions of 48 decisions, or 12,288 decisions in total. The chance in the first column belongs to one designated source. The other source is right on all remaining decisions. “Weaker” counts alarms that put the less reliable source in the lead.

| Chance | Policy | Sessions with an alarm | Alarms | To weaker | Questions | Wrong suggestions / all suggestions |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 100% | Early | 0 | 0 | 0 | 6,400 | 0 / 5,888 |
| 100% | Balanced | 0 | 0 | 0 | 4,608 | 0 / 7,680 |
| 95% | Early | 1 | 1 | 0 | 6,793 | 272 / 5,495 |
| 95% | Balanced | 1 | 1 | 0 | 4,901 | 362 / 7,387 |
| 85% | Early | 24 | 46 | 24 | 7,785 | 731 / 4,503 |
| 85% | Balanced | 17 | 32 | 16 | 5,793 | 1,066 / 6,495 |
| 70% | Early | 119 | 257 | 132 | 9,265 | 1,022 / 3,023 |
| 70% | Balanced | 112 | 205 | 106 | 7,565 | 1,586 / 4,723 |
| 50% | Early | 223 | 518 | — | 10,287 | 977 / 2,001 |
| 50% | Balanced | 213 | 405 | — | 8,824 | 1,719 / 3,464 |

At 85%, Early asked 1,992 more questions and made 335 fewer wrong suggestions. Among suggestions, the error rates were similar at 16.2% and 16.4%. Asking more often gave Early fewer opportunities to make a mistake and more chances to encounter a run of contradictory replies.

## How the check works

The [conversation study](change.md) runs the full player on shorter streams that include real changes. This separate check calls only the deployed [source policy](trust.mjs). It bypasses parsing, the neural network, cell damage and the interface. Its counts belong to this simulation alone.

Each session starts with empty scores and uses one topic and two named sources. The script alternates which name has the designated role across sessions. It draws the report order, assignment of the two values and outcome in advance. Both policies receive the same disagreements in the same order. All five rates use the same random draws with different thresholds. Results across policies and rates are paired.

Early allows one tentative suggestion before requiring another check. Balanced, labelled **Fewer checks** in the player, allows two. Both may ask sooner. Only a question receives the correct reply. The evaluator scores a tentative suggestion privately and gives the policy no feedback on it.

An alarm is a new switch recorded after three checked replies in a row favour the challenger. Every alarm here is a false signal of a change in the underlying rates. A switch can still improve the ranking if the earlier leader was the weaker source. One session can produce several alarms, including switches back. At 50% neither source has an advantage, so the CSV leaves `to_weaker` empty. These frequencies depend on session length, synthetic outcomes and the rule for supplying feedback.

## Reproduce

From the repository root or the extracted Recall kit, run the read-only check with Node.js 24.

```sh
node experiments/conversation/change-noise.mjs
```

It compares the generated summary with [change-noise.csv](change-noise.csv) after normalising line endings. Append `--write` to replace the summary intentionally.
