# Dated residence changes

This synthetic diagnostic has 24 groups with four passages each. Every passage asks about the intervening year, the later move year, the current home and an unrelated person. Reversal preserves the three residences but changes citation positions. Swapping years changes which home is current. Replacing the second move with a plan leaves the first home in effect. Eight additional probes are scored separately.

A completed move establishes a home until the next supported change. A question about the move year requires clarification because the month is unknown. Conflicting homes require clarification unless corrected. Visits and plans do not change residence. Relative days can be compared to each other but have no assigned year. Missing history calls for UNKNOWN. Exactness requires the action, values and supporting sentence numbers. Clarification and unknown responses carry no citations.

| Method | Main exact /384 | Answers | Exact answer precision | Additional probes /32 | Probe precision |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2.4 frozen | 368 | 299 | 299/299 (100.0%) | 31 | 18/19 (94.7%) |
| Last mention | 230 | 368 | 230/368 (62.5%) | 15 | 15/32 (46.9%) |
| Chronological | 299 | 368 | 299/368 (81.3%) | 28 | 19/23 (82.6%) |
| Last on labels | 240 | 384 | 240/384 (62.5%) | 15 | 15/32 (46.9%) |
| Chronological on labels | 312 | 384 | 312/384 (81.3%) | 28 | 19/23 (82.6%) |

Precision divides fully correct answers by all ANSWER responses. The first two baselines receive the same extracted timeline events and source years as the frozen reader. They use the requested person and time directly, removing question parsing. Both keep asserted moves and home statements. Last mention ignores time. Chronological takes the latest eligible date at or before the query and breaks ties by mention order. Neither implements transition clarification. The final two rows repeat those rules on generator-labelled facts to isolate extraction effects.

The 69 extra exact turns over chronological sorting all come from transition-year clarification. Both methods returned the same 299 correct answers on the main set. The current-home pairs below show that sorting was enough to recover the same dated changes in these examples.

## Matched pairs

Both sides of each pair must be exact, including the citation after any reordering. Each variant is compared with the original on 96 turns, of which 24 ask for the current home.

| Method | Reverse /96 | Swap dates /96 | Plan /96 | Reverse now /24 | Swap now /24 | Plan now /24 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2.4 frozen | 92 | 92 | 92 | 23 | 23 | 23 |
| Last mention | 23 | 23 | 46 | 0 | 0 | 23 |
| Chronological | 69 | 69 | 69 | 23 | 23 | 23 |
| Last on labels | 24 | 24 | 48 | 0 | 0 | 24 |
| Chronological on labels | 72 | 72 | 72 | 24 | 24 | 24 |

## Reader failures

The main-set failures involve the name Will. The relative-day reversal also tests whether document order overrides the meaning of today and yesterday. The repeated variants share names and events, so their errors are correlated.

| Group | Variant | Question | Expected | Returned |
| --- | --- | --- | --- | --- |
| T10 | base | Where does Will live now? | Sydney (sentence 3) | UNKNOWN |
| T10 | reverse | Where does Will live now? | Sydney (sentence 3) | UNKNOWN |
| T10 | swap | Where does Will live now? | Sydney (sentence 3) | UNKNOWN |
| T10 | plan | Where does Will live now? | Sydney (sentence 3) | UNKNOWN |
| T21 | base | Where did Will live in 2017? | Berlin (sentence 1) | UNKNOWN |
| T21 | base | Where did Will live in 2020? | CLARIFY | UNKNOWN |
| T21 | base | Where does Will live now? | Madrid (sentence 2) | UNKNOWN |
| T21 | reverse | Where did Will live in 2017? | Berlin (sentence 2) | UNKNOWN |
| T21 | reverse | Where did Will live in 2020? | CLARIFY | UNKNOWN |
| T21 | reverse | Where does Will live now? | Madrid (sentence 1) | UNKNOWN |
| T21 | swap | Where did Will live in 2017? | Madrid (sentence 2) | UNKNOWN |
| T21 | swap | Where did Will live in 2020? | CLARIFY | UNKNOWN |
| T21 | swap | Where does Will live now? | Berlin (sentence 1) | UNKNOWN |
| T21 | plan | Where did Will live in 2017? | Berlin (sentence 1) | UNKNOWN |
| T21 | plan | Where did Will live in 2020? | Berlin (sentence 1) | UNKNOWN |
| T21 | plan | Where does Will live now? | Berlin (sentence 1) | UNKNOWN |
| relativeReverse | probe | Where does Lena live now? | Paris (sentence 1) | Rome (sentence 2) |

## Reproduce

Run `node run.cjs` for the portable check. It regenerates the questions and annotations, verifies the stored predictions and extracted facts against their recorded hash, and recomputes the baselines, metrics and report. Run `node run.cjs --replay` to repeat inference with the frozen sibling viewer and compare its source hashes and outputs. Use `node cases.cjs` to print the full question set. Only `node run.cjs --save` replaces the archive.
