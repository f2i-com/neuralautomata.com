# Can a small extractor recognise a current score?

The experimental classifier made two false requests on unfamiliar wording. It treated “I never earned 4/8 myself” and “The score is 4/8 according to Sam” as direct personal reports. Additional wording checks caught both mistakes. **Keep the learned extractor out of the default chat.**

## Fixed comparison

Every route calls the pinned [2.8 guard](../controls/first.js). The experiment changes the observation it receives. Only score-like utterances containing one valid numeric expression are candidates. The classifier operates on words, punctuation and ordered word pairs with numbers masked. Its five classes are current, hypothetical, negated, reported and other. When accepted, the original score token is rendered as a canonical first-person assertion. Rejected candidates become a neutral non-observation. Rules, turn IDs, source metadata and explicit restrictions remain with the same evaluator. It owns scale validation, arithmetic, question permission, citations and state transitions. A short retry ledger suppresses duplicate IDs. The kit counts evidence only on emitted questions. The [full traces](traces.json) also keep all internal citations.

| Route | Kit turns | Kit conversations | New extraction | Correct trigger choice | False triggers | Missed drops |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Pinned deterministic route | 76/76 | 32/32 | 42/72 | 57/72 | 0/54 | 15/18 |
| Learned candidate decision | 52/76 | 15/32 | 44/72 | 58/72 | 2/54 | 12/18 |
| Learned plus explicit veto | 52/76 | 15/32 | 48/72 | 60/72 | 0/54 | 12/18 |
| Extension on unmatched wording | 76/76 | 32/32 | 48/72 | 60/72 | 0/54 | 12/18 |
| Correct structured event | — | — | 72/72 | 72/72 | 0/54 | 0/18 |

The first two result columns cover the public kit. Other columns cover 18 new pairs of current and disqualified phrasings, each repeated at 4/8 and 6/8 with the same 5/8 baseline. Each probe starts from an identical armed state. An extraction is correct only when the score and scale match the generic personal score or a disqualified report supplies no personal observation. A silent answer can be correct even when the model missed a real improvement. With correct extractions, there were no comparison errors. The oracle checks the structured comparator directly and sends a lossless canonical event through the same guard.

The five-way model identified the intended class on 44/72. The checked extension, added after inspecting the kit regression, preserves recognised observations and proposes additional events for unfamiliar wording. It adds “I earned 4/8 myself”, “I got 4/8 in the final” and “My result is 4/8”. It needs a fresh independent test. These controlled examples were written by the implementer. They measure a narrow score parser in isolation. The release chat does not load this model.

## Reproduce

Run `node optional/run.cjs --verify` from the experiment root using Node 24. Omitting the flag regenerates [weights](weights.json), [scores](results.json) and traces. The test trains sparse softmax regression for 12 epochs with 424 features and 2,120 parameters. Training uses 80 synthetic templates with ten values each. Twenty distinct validation templates with three values each select a threshold maximizing current detections minus four times false accepts. Training and validation exclude the kit. Seed 11 supplies the recorded weights (48,646 bytes). Seeds 23 and 47 produced identical challenge counts and threshold 0.65. This is a closed synthetic inventory with few distinct contexts. The extremely conservative kit result illustrates the risk of learning surface word patterns.
