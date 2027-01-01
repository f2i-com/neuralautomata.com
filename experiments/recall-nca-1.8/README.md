# Recall NCA 1.8

**How many facts can one sentence carry?** On 16 fresh English conversations, Recall NCA 1.8 answered **85.0%** of questions correctly. Version 1.7 answered **44.6%**. The harder test was retaining every update in a sentence, with no omissions or extra claims. That rose from **28.8% to 73.1%**.

[Open the offline lab](viewer/Recall%20NCA%201.8.html) · [Viewer guide](viewer/README.md) · [Reproduce the study](REPRODUCE.md) · [Published 1.7](https://neuralautomata.com/experiments/recall-nca-one-seven/)

![The lab separates Baran’s city and occupation into two clickable facts](viewer/preview.png)

## Follow the links

The first example is “Baran lives in Hobart, where he works as a baker.” Version 1.7 rejected the two values together. In 1.8 each becomes its own report from the same speaker. Select **lives in** or **works as** to ask about either field.

Try these inputs individually in **Edit text**.

| Statement | What to check |
|---|---|
| Eoin is followed by Cécile, with Akio following her. | Cécile follows Eoin. Akio follows Cécile. Who Eoin follows remains unknown. |
| Amara, who lives in Perth, helps Niko, who trusts Lúcia. | Amara lives in Perth. Amara helps Niko. Niko trusts Lúcia. |
| Vera is a nurse and helps Davi, who works as a baker. | The two jobs belong to different people. Vera helps Davi. |

**Linked facts** shows how the selected turn was interpreted, including statements that may later be corrected. **People & facts** shows the answers after the conversation. **Grid probe** lets you remove part of the memory and ask again. Each replay starts from the transcript. The display distinguishes the model’s score for linking a name from its score for reading a stored value. Neither score verifies that the language was understood correctly.

## Where the improvement came from

The 4 × 4 cellular grid, trained write gates, speaker banks and sum-and-clip reader are unchanged from 1.7. The new component assigns names to facts **before** they enter the grid.

1. A small vocabulary tags names, values, relationship words, clause markers and a few signals of uncertainty. Explicit rules expand some shared subjects, omitted verbs, lists, corrections and contrasts. Names and literal values stay outside the neural network.
2. A bidirectional recurrent network reads up to 40 typed tokens. For each candidate fact, one learned pointer selects who the fact describes. A second selects the target of a personal relationship. A skip option lets the model omit an unsupported event. Position-specific vectors let the model learn which nearby name matters for a given construction.
3. Grounding checks require evidence of a preference, residence or occupation. The system accepts a pointer only above its 0.55 threshold. It passes accepted claims to the existing 1.7 parser and grid in order, retaining the speaker. The previous parser handles ordinary single claims, short replies and questions. The resulting system combines rules with learned decisions.
4. A live question takes seven ticks. Incoming questions scan each person’s outgoing field at the output cell. Disputed targets do not supply a confirmed match. Questions are single-field lookups. Reading all links correctly does not establish multi-hop reasoning.

The additional network has 29,772 parameters. It was trained independently for each checkpoint on 20,000 synthetic, name-free sequences generated from 207 patterns. The first revision made errors in the middle of long chains. The second added a learned, query-dependent representation of distance and a preference for nearby mentions. It used the same training sequences. Both models and their results are included.

## Fresh conversation test

Two separate agents wrote challenge sets without access to the implementation or results. Each set contains 16 scripts, 64 speaker statements and 96 interleaved questions. The first set guided revision. The second set was kept unseen until after the revision was frozen. All figures below use the **second set**, with 142 expected report or withdrawal events per run. Five matched checkpoints produce 480 question outcomes and 320 sentence outcomes. Those are repeated measurements on the same 16 scripts.

| Condition | Questions correct | Sentences with every update correct |
|---|---:|---:|
| Frozen 1.7 | 214/480 (44.6%) | 92/320 (28.8%) |
| Same 1.8 preprocessing with simple left/right name selection | 375/480 (78.1%) | 190/320 (59.4%) |
| **1.8 with learned pointers** | **408/480 (85.0%)** | **234/320 (73.1%)** |
| Correct updates supplied directly to the grid | 480/480 | 320/320 by construction |

The last row bypasses statement interpretation while leaving the questions and grid intact. It isolates the bottleneck in these scripts. Written updates are compared by speaker, action, person, field and value, including duplicate counts and the final value at each edited address. The 1.8 system recovered 594 of 710 required events (83.7%) and 594 of its 622 writes were correct (95.5%). Version 1.7 recovered 261 of 710 (36.8%) and 261 of its 266 writes were correct (98.1%). The gain in coverage came with more incorrect writes.

| Conversation type | 1.7 answers | 1.8 answers | 1.8 complete sentences |
|---|---:|---:|---:|
| Relative clauses | 49/120 | 115/120 | 69/80 |
| Shared subjects and omitted words | 40/120 | 88/120 | 44/80 |
| Corrections and disagreements | 90/120 | 105/120 | 65/80 |
| Mixed conversational language | 35/120 | 100/120 | 56/80 |

Per-checkpoint 1.8 question counts were 82, 81, 81, 82 and 82 out of 96. The mean improvement over 1.7 was 40.4 percentage points, with a descriptive 95% paired script-bootstrap interval of +28.1 to +51.5. Resampling keeps the questions, checkpoints and models for each script together.

Much of this gain was already present with the simple positional control. The learned pointers added 13.8 points on whole sentences (interval +1.6 to +27.5) and 6.9 points on questions (interval −0.2 to +15.2). That second interval includes zero. The small, deliberately challenging sample cannot establish performance on unrestricted conversation.

[Unseen scripts](validation/dialogues.txt) · [Gold updates](validation/facts.json) · [Answers](results/answers.csv) · [Sentence errors](results/sentences.csv) · [Clause decisions](results/decisions.csv) · [Summary and intervals](results/scores.json)

## A failure the question score hid

The [first prototype](first/stress.md) got all three endpoint questions right on **336 incomplete memory boards**. It often lost a relationship in the middle. The revised model recovered every entry in 900/900 controlled single-sentence trials covering two to six links, including passive and reversed sequences. The same facts written individually gave 300/300 complete boards for both versions. Erasing all cells removed the correct answers even though names and discourse cues remained available.

These are repeated variations of three linked forms with fixed question templates. The controlled test informed the revision. Its perfect score applies to those patterns. Performance on newly written conversations was lower.

| Study stage | 1.7 | First 1.8 prototype | Revised 1.8 |
|---|---:|---:|---:|
| First challenge set, later used for development | 128/480 | 336/480 | 462/480 |
| Second challenge set, fresh at scoring | 214/480 | 367/480 | 408/480 |
| Earlier 1.7 unfamiliar conversation panel | 177/300 | 274/300 | 274/300 |

[Chain controls](stress.md) · [First run](first/results/scores.json) · [Two 1.8 versions on the fresh panel](results/comparison.csv) · [Earlier 1.7 scripts](baseline/replication/dialogues.txt)

## Remaining limits

Shared wording is the largest gap. In “Luz lives in Hobart, as does Ivo, who’s a nurse,” the lab can remember Ivo’s job but miss his city. More seriously, “The person Hugo follows at rehearsals is Maël, who trusts Nadia” can cause the system to say Hugo follows Nadia. Of the 72 incorrect question responses, 55 were Unknown, 10 were unwarranted conflicts and seven were other incorrect values.

The lab supports 16 people including relationship targets and eight speakers. Each source has one current value for each person and field. The fields cover preferred colour (red, blue, green, gold), residence (Sydney, Perth, Hobart, Darwin), occupation (baker, nurse, pilot, teacher), trusts, helps and follows. Names are capitalized single tokens, including many accented and hyphenated names. Ambiguous pronouns, unsupported words, questions about several fields and very long sentences can still cause missed or misassigned updates. Capacity is checked per individual write. Earlier accepted facts in a turn remain if a later one overflows.
