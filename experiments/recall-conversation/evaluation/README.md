# Conversation audit

This audit runs the public application on **text**, including its statement handling, memory reads, corrections, decisions to decline and reload behaviour. It complements the [typed memory benchmark](../benchmark/). An independently constructed suite can still contain ordinary phrases that occurred during training.

## Results

| Check | Earlier prototype | First run | After wrapper fixes |
| --- | ---: | ---: | ---: |
| Exact answer and path, 1–3 reads | 38/60 | 57/60 | 57/60 |
| Exact answer and path, 4–5 reads | 0/40 | 40/40 | 40/40 |
| Both orders correct, 3–5 reads | 5/30 pairs | 30/30 pairs | 30/30 pairs |
| Unsupported or ambiguous requests declined | 19/20 | 20/20 | 20/20 |
| Conversation checks | 168/184 | 180/184 | 184/184 |
| Pronoun follow-ups within those checks | 0/16 | 12/16 | 16/16 |
| Earlier development questions | 23/30 | 30/30 | 30/30 |

The [first run](initial.json) returned the correct answer and full path on 97 of 100 questions. Three one-step questions prompted a rephrase. These were “What is Bryn’s line of work?”, “Do you remember what Suri prefers?” and “Who is the person who mentors Suri?”. The model made no wrong assertions on this particular set. The earlier app got 39 answers right, including one through a wrong path, made 11 wrong assertions and declined 50.

In four separate conversations “Where do they live?” was incorrectly rewritten with an extra verb ending. [The wrapper revision](../model/revisions.patch) changed pronoun handling and added checks on which requests can trigger a read or write. The weights stayed fixed. [The rerun](results.json) corrected all four follow-ups. Its scores are regression checks after seeing the first failures. The 100-question and 20-control scores did not change.

## How much wording was new?

After scoring, we [checked exact prompt overlap](overlap.json) by masking the subject, normalising apostrophes and question contractions, stripping final punctuation and reproducing the planner’s tokenisation. The 100 prompts were distinct. Of these, 59 occurred in current training and two in current validation. The previous wording study shared one prompt that already occurred in the current model data. **36 of the remaining 39** had correct answers and paths. Excluding a further two prompts found in the previous model’s data gives **34/37**, comprising 16/19 on shared depths and 18/18 on longer chains. This is a post-hoc breakdown. Familiar constructions and operations can recur even with a new token sequence.

Run `python -B evaluation/overlap.py` to regenerate the current training split and compare the counts with the saved report. This uses the archived list of matching prompts for the previous model. Add `--check-old` to regenerate that list from the previous prototype’s source, which requires PyTorch. The overlap counts apply only to the 100 named-subject questions. They do not describe the dialogue turns or controls.

## Reproduce

Use Node 24 from the app directory. The standard check needs no network, Python, old app or training data.

```sh
node evaluation/run.mjs --protocol
node evaluation/run.mjs
```

The first command verifies the frozen input and answer-key digest without loading the app. The second creates fresh sessions, repeats the checks and compares every result with [the recorded run](results.json). A successful comparison confirms reproducibility, including known errors. To replay [the prior app](baseline.json), place the previous `recall-reasoner` source folder beside this project and run `node evaluation/run.mjs --baseline`. The optional `--write` flag replaces the corresponding measurements on disk.

## How to read the scores

The [test protocol](protocol.mjs) was written independently, without reading the new training text, app implementation or scores. The audit inputs, expected paths, conversation schedules and development checks were locked together before running either app. Their SHA-256 digest is `1e51d61a0ff46bbe98bcb1868596e4be66febb3c4fd0eb1babc6b0980d6423df`. The comparison uses the public methods for sending one message or choosing a report. It inspects the fact list independently of the answer. Expected values come from a separate table in the scorer.

- **100 questions** cover one to five memory reads, 20 per depth. Each depth has four cases per final field. The graph contains eight fictional people and 40 facts. Every field has a value. A wrong route can produce a plausible answer. A fresh instance receives the same saved state before each question.
- **Exact** requires the right answer and the complete ordered list of people, fields and intermediate values. **Pass** additionally requires the visible facts to survive loading and questioning without changes. **Correct** counts the answer only. Getting the answer by a wrong route is possible in a small graph.
- **Paired questions** use the same person and wording with two different expected answers. At depth two the first link changes. At depths three to five the paths use the same set of words, including multiplicity, but in different orders. Both questions must pass to credit a pair.
- **20 controls** include unrepresented attributes and relationships, yes/no questions outside the scope of these field lookups, ambiguous questions and requests for six reads. A decline means an explicit non-answer, an unknown or a request to rephrase, without changing visible facts. This does not establish that the reason given was helpful. Exceptions do not count.
- **32 scripted conversations** contain 184 checks across independent sessions. Named-person writes require both a storage acknowledgement and the right value in the fact list. Follow-up references target the explicit subject after an attribute lookup and the person returned by a relationship lookup. Corrections change either a fact or an intermediate link. A missing value requires an unknown response. A disputed report requires both values with their original sources. Reload crosses JSON into a new instance. Clear checks the visible fact list; no permanent deletion or recovery claim is implied.
- **Development checks** come from the earlier [wording study](development.json). The original suite had 30 supported questions and six controls. One of those controls now falls inside the five-read limit. It appears separately, leaving five unsupported controls common to both versions.

These are small, correlated examples from scripted scenarios. They measure the integrated app under specific conditions. They cannot isolate a change in learned weights from changes in parsing, recall rules or interface logic. The earlier app supported only three reads, so the shared first three depths give the fairest head-to-head comparison. Longer cases test the expanded scope. No overall percentage combines the separate suites.
