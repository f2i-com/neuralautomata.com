# Linked facts in a single report

Every input describes a path through three to seven invented names. Each edge records who follows, trusts or helps whom. We rotated the three verbs and reversed every edge while keeping its verb. The two name lists, three rotations, two directions and five checkpoints give 60 runs per table cell. These are matched variations of four sentence patterns, so the counts cannot estimate accuracy in free conversation.

## Exact memory boards

| Version | Form | 2 links | 3 | 4 | 5 | 6 | Both directions |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.7 | separate | 60 | 60 | 60 | 60 | 60 | 150/150 |
| 1.7 | coordinated | 60 | 0 | 0 | 0 | 0 | 30/150 |
| 1.7 | relative | 60 | 0 | 0 | 0 | 0 | 30/150 |
| 1.7 | passive | 0 | 0 | 0 | 0 | 0 | 0/150 |
| 1.8 | separate | 60 | 60 | 60 | 60 | 60 | 150/150 |
| 1.8 | coordinated | 60 | 60 | 60 | 60 | 60 | 150/150 |
| 1.8 | relative | 60 | 60 | 60 | 60 | 60 | 150/150 |
| 1.8 | passive | 60 | 60 | 60 | 60 | 60 | 150/150 |

Each board must recover every expected fact and leave every other field unknown. The final column counts pairs where both the original and reversed paths were exact, pooled over all five lengths. Separate reports give one simple sentence per turn. Coordinated reports name the previous target again as the next actor. Relative reports use “who” for the previous target. Passive relatives describe the same path from the opposite end, so their order of mention also changes.

## Writes and reads

| Version | Exact writes | Omitted | Extra | Reversed | All three answers correct |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1.7 | 420/1200 | 2880 | 0 | 0 | 420/1200 |
| 1.8 | 1200/1200 | 0 | 0 | 0 | 1200/1200 |

Each version receives 4,800 intended writes across 1,200 sessions. We compare accepted writes by speaker, action, actor, relationship and target, including duplicates and ignoring order. A reversed edge contributes one omission and one extra. Each question starts on an independent copy. We ask for the first target, the last actor and a missing outgoing link from the final person. These are single-edge probes. They do not test multi-hop reasoning.

Across the three linked forms, 1.8 recovered every fact in 540/540 reports with two to four links, 180/180 with five and 180/180 with six. We also checked all interior links. The [first model](first/stress.md) passed the endpoint questions on 336 incomplete boards, which prompted the position-aware revision.

After seven ticks we erased all 16 memory cells while keeping names and conversation cues. The first question then returned Unknown in 2400/2400 sessions. Among the 1860 sessions that answered correctly before erasure, 1860 changed to Unknown.

Run `python -B stress.py` to regenerate [the full records](results/stress.csv), [the grouped counts](results/stress-summary.csv) and this page.
