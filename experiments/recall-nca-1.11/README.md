# Recall NCA 1.11

**Can a fact arrive after a comparison? Can one answer tell the grid what to read next?** Recall NCA 1.11 keeps unresolved comparisons open and follows questions through two to six successive memory reads.

[Open the offline lab](viewer/Recall%20NCA%201.11.html) · [Multi-hop study](MULTIHOP.md) · [Lab guide](viewer/README.md) · [Reproduce the study](REPRODUCE.md) · [Published 1.10](https://neuralautomata.com/experiments/recall-nca-one-ten/)

## Who does the person Lance trusts trust?

Choose **Try multi-hop** in the lab. Mia says Lance trusts Alice and Alice trusts Vera. Jin says Orla trusts whoever Alice trusts. Version 1.10 stops at **Alice** with a 96.6% readout score. The new reader uses Alice as the next address, looks up whom she trusts and returns **Vera**. Replace Vera with Otis and the result becomes **Otis**. Each score belongs to one read.

![The question inspector follows Lance to Alice and Alice to Vera](viewer/hops.png)

A new 339-parameter neural controller proposes when to continue, answer or stop. The first independent set scored **46/50** per checkpoint. Four questions used an unsupported way to ask about a job. After a grammar update, the reader answered **40/40** in a second independent set. Both direct input-cell reads and a fixed decision rule tied the full reader on intact data. [The detailed experiment](MULTIHOP.md) separates dynamic addressing, learned control and cellular propagation.

## Rafi and Edda follow the same person

A comparison can arrive before either person’s target is known. Recall NCA 1.11 remembers which two fields should agree and waits for evidence about either person.

![The lab follows Uma’s evidence for Rafi and Nell’s comparison to a new report that Edda follows Anouk](viewer/preview.png)

## Try the comparison in either direction

> Uma: Rafi follows Anouk.  
> Nell: Rafi and Edda follow the same person.

Ask “Who does Edda follow?” Version 1.10 answers **Unknown**. Version 1.11 retrieves Anouk from Rafi’s record and writes **Edda follows Anouk** under Nell’s name. Select **Edda first** to reverse the direction.

Select **Link first**. With only Nell’s comparison, both answers are Unknown. Add Uma’s report about either person. Select **Link history** to see the original [waiting state](viewer/waiting.png) and the [later answer](viewer/resolved.png). The evidence still belongs to Uma and the inferred report belongs to Nell. If Uma later changes her report, Nell’s earlier statement remains an independent snapshot.

| What the grid holds when a comparison arrives | How 1.11 responds |
|---|---|
| One clear value and one empty field | Write the value to the missing side under the comparison speaker. |
| Two empty fields | Keep the comparison open until relevant evidence arrives. |
| A person has conflicting sources | Wait for a correction or withdrawal that clears the dispute. |
| Both people have the same clear value | Confirm agreement without adding a duplicate report. |
| Each has a clear value and they differ | Flag the disagreement and preserve both records. |
| A tentative, negative or ambiguous comparison | Skip the inference. |

A pending comparison can be withdrawn by its speaker. It can also participate in a chain. If Edda and Niko share a target, and Rafi and Edda share a target, one later report about Rafi can supply all three answers. A directional comparison such as “Edda follows the same person as Rafi” retains 1.10’s one-time lookup behaviour.

## What changed

The 4 × 4 neural memory and its trained weights are unchanged. The new controller operates during question answering. [The English rules for statements](language.py) identify a pair of people and a shared field. They also recognise more ways to report evidence, such as “My notes say Rafi follows Anouk” and “I have Éva down as liking green.” An unqualified “I heard Rafi follows Anouk” counts as a report by the current speaker. A tentative “Maybe Rafi follows Anouk” supplies no confirmed value.

[The session](symmetry.py) keeps up to 32 unresolved comparisons outside the neural grid. Each entry stores the two names, field, speaker, turn and control flags. It holds no answer value. A relevant write or withdrawal prompts new queries at the opposite corner of the grid. An inferred write can trigger another waiting comparison. Once resolved, that link leaves the list.

[Intervention tests](test_recall.py) repeat the same words after changing the settled target throughout the grid. Edda’s answer changes from Anouk to Zita. Holding the output cell at zero prevents the inferred write. These checks distinguish the stored evidence from the grammatical link. The lab’s separate grid probe operates on the final conversation state.

## Independent conversation test

A separate author wrote [16 short conversations](holdout/dialogues.txt) with [72 expected updates](holdout/facts.json), without access to the implementation. Each script contains four speaker turns and six external questions. Five matched checkpoints repeat the same 96 questions and 64 turns. An exact turn has the right reports and withdrawals, with the right speakers, and no additions.

| Challenge | 1.10 answers | 1.11 answers | 1.10 exact turns | 1.11 exact turns |
|---|---:|---:|---:|---:|
| Symmetric comparisons | 50/120 | **120/120** | 40/80 | 75/80 |
| Evidence arriving later | 70/120 | **120/120** | 55/80 | 80/80 |
| Indirect reports and withdrawals | 79/120 | **112/120** | 47/80 | 75/80 |
| Uncertainty and disagreement | 110/120 | **120/120** | 75/80 | 80/80 |
| **Overall** | **309/480 (64.4%)** | **472/480 (98.3%)** | **217/320 (67.8%)** | **310/320 (96.9%)** |

The question gain was **34.0 percentage points**, with a 95% paired bootstrap interval of +22.5 to +45.4 points over scripts. The new reader gained 164 correct answers and lost one. It recovered 356 of 360 expected updates with nine extra writes. Each of the five checkpoints answered 96, 90, 96, 96 and 94 questions correctly, respectively. The small, constructed panel measures these forms of conversation. Its score cannot establish accuracy in unrestricted chat.

### How important was waiting?

| Same scripts and checkpoints | Correct answers | Exact turns |
|---|---:|---:|
| Frozen 1.10 | 309/480 | 217/320 |
| Allow evidence from the first person only | 407/480 | 270/320 |
| Allow evidence from the second person only | 394/480 | 267/320 |
| Look up both sides once and discard unresolved links | 418/480 | 281/320 |
| Keep the links with the earlier evidence parser | 442/480 | 285/320 |
| **Complete 1.11** | **472/480** | **310/320** |
| Supply the labelled updates to the existing grid | 480/480 | 320/320 |

Waiting gained 54 correct answers over a single immediate check. On the delayed subset alone, it raised the score from 70 to 120 out of 120. In the full test, 39 of 85 inferred writes occurred on a later turn. The 1.11 parser for indirect evidence gained another 30 answers in its separate comparison. The effects of these controls can overlap.

Across [300 controlled scripts](stress.md) repeated on five checkpoints, all 1,500 histories and boards matched. All 3,120 answers were correct. In 60 cases, an attempt by another speaker to cancel a waiting comparison returned a parser error and left the correct link intact. On the nine earlier panels, 1.11 gained 90 correct answers and lost none across 3,600 question outcomes. Those earlier examples informed development.

## Remaining errors

**A messenger can still be mistaken for the subject.** In script c02, “Pavel told me that Lale lives in Perth” sometimes placed Pavel in Perth. That hid a disagreement about Lale and let the reader infer Hobart for Esme too soon. One question about Esme at checkpoint 2 was correct in 1.10 and wrong in 1.11. Script c03 exposed a similar problem with “Dara says that Inès likes green.” All eight missed answers involved those two scripts.

A correct answer can also conceal a faulty edit. In a02, “I was mistaken” caused an extra withdrawal before a replacement report. Exact-turn scoring catches that error. The fairest next test would vary the speaker, messenger and subject independently, then check that a correction affects only the appropriate speaker’s claim.

The grid supports 16 people including targets, eight speakers and six fields. Colour, city and job each have four possible values. Trust, help and following each have one target per person per speaker. A pending link consumes no person slot until a write occurs. An inferred write can fail at capacity. Links are processed in conversation order, so resolving a chain is sensitive to when evidence becomes available. The method does not revise past inferences automatically when a later report changes.

[Question outcomes](results/answers.csv) · [Turn-level errors](results/sentences.csv) · [Decision traces](results/decisions.csv) · [Scores and paired intervals](results/scores.json)
