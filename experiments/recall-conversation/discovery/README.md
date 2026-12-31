# Can objects predict who meets next?

At a community arts centre, Mira arrives carrying a cello. The learner has seen her with Leo when instruments were present and with Finn around printing tools. It predicts **Leo and tuning**. Change the cue to a roller and the forecast becomes **Finn and printing**. These are hypotheses about the next recorded visit. Repeated meetings provide no evidence of friendship, mentorship or intentions.

## Try the discovery lab

The opening state contains 12 fictional visits. Visit 13 confirms the first forecast. Visit 14 contradicts it. The learner withdraws the link and waits at visit 15. Two observations with Kai then support a new forecast for visit 16. Later visits include an isolated exception and an unfamiliar object.

Try correcting the partner on visit 7 from Leo to Kai before revealing visit 13. The earlier observations now disagree and the forecast is withdrawn. Removing visit 7 leaves only one meeting as evidence. Corrections and retractions replay the remaining visits in their original order. Earlier scores preserve what was actually predicted and observed at the time. Resetting starts a fresh scoring session.

The demonstration is scripted to illustrate these cases. Across its 24 reveals there are 15 confirmations, three refutations and six abstentions. The larger generated study below tests separate event sequences.

## What the model sees

[The learner](learner.mjs) receives one observed visit at a time. Each contains an arriving person, a partner, two objects and an action. The first object is visible on arrival. The other object, partner and action remain hidden until the forecast is checked. No room, relationship, group ID or change indicator is supplied to the learner.

1. **Discover object groups.** Each object gets a vocabulary coordinate on first observation. A normalised vector marks the two objects present. The nearest prototype wins if its cosine similarity exceeds 0.20. Otherwise the learner creates a new group. The winning prototype becomes the normalised sum of its observed object counts. Names and actions play no part in this assignment. Group numbers start at one, in discovery order. Replaying edits can change the numbers.
2. **Learn from outcomes.** The learner tracks the frequency of each action in the group. It also counts recent meetings for each arriving person within that group. A directed pairing is active when the two latest relevant visits had the same partner. The interface shows support among the latest three relevant visits and the observation IDs behind a forecast. Each group displays its two most frequent objects and most frequent action.
3. **Make a forecast.** The single visible cue is compared with current prototypes. Zipp can compute this matrix product in a prepared graph. The portable JavaScript implementation reads the equivalent coordinate of each prototype. The best score must reach 0.18 and exceed the runner-up by at least 0.08. An unfamiliar cue, fewer than two group observations, action support below 60% or an inactive pairing triggers abstention.
4. **Check both parts.** A confirmation requires the right partner and the right action. A wrong guess counts as a refutation. Abstentions have their own count. The forecast is checked before the new observation updates the model.

## Seeded study

[The generator and scoring code](benchmark.mjs) produce 64 independent seeded runs of 72 visits each. Each world has three arriving people, three possible partners and three object families. Each arriving person participates in two different settings with distinct partners. The hidden combinations occur six times in each half of the session. Visits within each half are randomly ordered. One combination changes partner permanently after the midpoint. A different combination has a single exception at its fifth appearance.

Each setting has four objects. In 70% of visits a common object is paired with another random object. The remaining visits use a random distinct pair. The order is random. Object families are disjoint, and each has a consistent action. These simplifications make the data unusually clean. They also mean success on the action component can follow directly from familiar objects. The label-free learner has no pretrained vocabulary or outside examples. All rules and thresholds are fixed during the study.

| Method | Confirmed | Refuted | Abstained | Forecasts issued | Correct among issued |
|---|---:|---:|---:|---:|---:|
| Learned groups and recent meetings | 3,082 | 116 | 1,410 | 69.4% | 96.4% |
| Exact object for pairing | 2,629 | 140 | 1,839 | 60.1% | 94.9% |
| Last exact match | 3,597 | 244 | 767 | 83.4% | 93.6% |
| Person alone for pairing | 688 | 967 | 2,953 | 35.9% | 41.6% |
| Lifetime partner vote | 2,975 | 392 | 1,241 | 73.1% | 88.4% |
| Shuffled partners | 401 | 735 | 3,472 | 24.7% | 35.3% |

Each row covers 4,608 opportunities, including the first two appearances of every combination. Exact-object pairing restricts partner evidence to meetings containing the same cue in either object position. Person-only pairing drops the group restriction. Both retain the learned action and cue checks. The lifetime vote uses the most frequent partner within the group, requiring at least two observations and no tied leader. The shuffled control permutes the partner column independently within each half, preserving frequencies. It learns from and predicts that permuted stream. Last exact match simply copies the partner and action of the latest visit containing that person and cue.

The last-match table gave 515 more correct answers and 128 more wrong ones than the learned rule. The learned rule’s higher precision comes with a cost in unanswered visits. The same trade-off appears when testing a change of cue.

### Can the model respond to a change?

On the first visit after the permanent switch, it made 54 wrong predictions and abstained 10 times. On the second, it made four wrong predictions and abstained 60 times. On the third, it was right in 54 of 64 worlds, wrong once and abstained nine times. The lifetime vote was right in one world on that third visit. On the separate isolated exception the learned method made 53 mistakes and abstained 11 times. A single unexpected visit does not tell the learner whether the change will last.

### Does the visible object matter?

After training, each person received two additional visits with different cues and different expected partners and actions. Neither visit updated the learner before both were scored. Of 192 such pairs, the learned model attempted both predictions on 168 and got both right on 167. Last exact match got both right on 188. The person-only rule got both right on zero. These are paired hypothetical probes with generated answer keys. They do not establish causal effects on how real people behave.

### Did the model recover the groups?

The scorer alone knows which object families generated the visits. Of 52,992 same-family event pairs within worlds, 48,926 shared a discovered group, or 92.3%. No pairs crossed families. The model recovered exactly three groups in only 30 of 64 worlds. It sometimes split one true group into several fragments when the first object pairs had little overlap. This measure describes the grouping of observed events. The forecast scores above concern later events. Individual visits and pairs within each world are correlated.

## Reproduce

From this directory, run the checks with Node 24. [The test script](test.mjs) verifies the opening session, alternate cues, retractions, corrected evidence, replay and invariance of concept assignments under changes to names and actions. The benchmark compares its full output with [the recorded measurements](results.json), including per-world results. Use `node benchmark.mjs --write` only to replace that record after an intentional change.

```sh
node test.mjs
node benchmark.mjs
```

In the website checkout, `node test.mjs --zipp` also compares complete snapshots with the CPU JavaScript and WebAssembly Zipp backends. The standalone version needs no Zipp files.

[The session API](lab.mjs) exposes `createLab(runtime)`, `snapshot()`, `next()`, `reset(n)`, `predict(person, cue)`, `revise(id, patch)`, `remove(id)`, `save()`, `load(snapshot)` and `dispose()`. Await the factory, predictions and state changes. A saved session records the initial visit count and the ordered operations used to reconstruct it. A cue probe leaves state unchanged. Visit IDs start at one and remain stable after removals. The round is the count revealed so far, including retracted visits. A null pending record marks the end. A pending record with no partner means the model is waiting for evidence.
