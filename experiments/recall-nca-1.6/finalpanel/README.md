# Final conversational memory panel

This independently written fixture contains 12 English dialogues with five scored questions each. Each of the four groups contributes 15 questions. The 81 statements use two or three speakers per dialogue and include names with Unicode characters.

| Group | What the questions test |
| --- | --- |
| direct | Recall of explicit statements while keeping people and relations distinct |
| paraphrase | Recognition of the same facts expressed in different words |
| pronouns | First-person references to the speaker and third-person references grounded in the preceding conversation |
| correction | Changes to one speaker's report while preserving independent reports and unrelated facts |

Start with empty memory at each heading. Read the lines in order. A speaker's latest statement about a person and a field replaces that speaker's earlier value for the same pair. Retractions remove only the retracting speaker's report for that pair.

At each question, provide only the text after the vertical bar to the system. Compare the answer with the single token between the question mark and the bar. One distinct active value gives the answer, even when several speakers agree. No active report gives `Unknown`. Different active values give `Conflict`. Questions and answer keys do not update memory.

The answer key was checked against the preceding statements. The fixture was frozen before evaluation, without consulting the implementation, other benchmarks or model outputs. The SHA-256 digest covers the exact bytes of `dialogues.txt`.

```text
e1e5203cfd2ff585c8673729013a239fe4c41ba2d9c0a932c7c3a531e6589a01
```
