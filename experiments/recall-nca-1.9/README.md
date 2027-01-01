# Recall NCA 1.9

**Which words does “and so does Saskia” bring with it?** On 16 unseen scripted conversations, 1.9 answered **75 of 96 questions** correctly, up from **54** for 1.8. In the four conversations centred on shared wording within a turn, the score rose from **11/24 to 23/24**. Choosing just the right fact from several candidates is still difficult.

[Open the offline lab](viewer/Recall%20NCA%201.9.html) · [Viewer guide](viewer/README.md) · [Reproduce the study](REPRODUCE.md) · [Published 1.8](https://neuralautomata.com/experiments/recall-nca-one-eight/)

![The lab traces Cato’s report from Jules to Saskia and compares the answers in both versions](viewer/preview.png)

## Try it

> Cato: Jules likes blue and so does Saskia, at least for the uniforms.

Ask “What colour does Saskia like?” The 1.8 reader returns **Unknown**. The 1.9 reader recovers **blue**. Both already answer the shorter “Jules likes blue and so does Saskia” correctly. The extra phrase exposed a limitation of 1.8. It also exposes a limitation of 1.9. The grid has no separate field for uniforms, so it loses the restriction on that preference.

In the lab, choose **Edit text** and try these two turns.

> Ken: Jules likes blue and lives in Perth.  
> Mai: Same city for Saskia.

Saskia’s city should be **Perth**, attributed to Mai. Her colour should be **Unknown**. Replace the second line with “Mai: Saskia does both.” and ask again. Now her colour should be **blue**. If Ken subsequently changes Jules’s city, the existing report about Saskia stays put.

## What changed

The 4 × 4 cellular memory, question reader and earlier name-binding models are unchanged. A new English parser identifies omitted wording, grouped subjects, short replies and parallel lists such as “Loïc works as a nurse and Nessa as a teacher.” It calls the existing parser for ordinary claims.

1. The parser keeps up to six distinct addresses from the latest accepted group of reports, together with their grammatical roles. Each address identifies a person, a field and a speaker. A brief social remark can intervene. The list contains no copies of the reported values.
2. A learned selector scores each candidate using the auxiliary verb, focus words such as “both” or “former”, any named field, the roles of the people and the availability of the evidence. It sees grammatical features without the names or values. Scores at least 0.5 qualify. English patterns and the interpretation of those features are hand-designed.
3. For each selected address the system checks that the input cell holds one clear value from that speaker. It uses the value to form an ordinary new claim under the **current** speaker. Passive wording can change the target instead of the actor. Reports travel through the grid. A question reads evidence from the opposite corner.
4. To check where the value comes from, the [intervention tests](test_recall.py) edit only Jules’s input cell before Mai says “So does Saskia.” Changing blue to green makes Saskia’s answer green. Editing only the output cell leaves it blue. Erasing the input cell prevents the new report. Erasing the whole settled grid removes the answer.

## Fresh conversation test

A separate author created [16 English scripts](final/dialogues.txt) and [the expected updates](final/facts.json) without seeing the implementation. The revised model and scorer were frozen before scoring or inspecting these examples. Each script has four speaker turns and six external questions. The five matched checkpoints all produced the same totals below. Counts are shown **per checkpoint**. Repeating the scripts does not create more independent conversations.

| Challenge | 1.8 questions | 1.9 questions | 1.8 exact turns | 1.9 exact turns |
|---|---:|---:|---:|---:|
| Shared wording within a turn | 11/24 | **23/24** | 5/16 | 15/16 |
| Selecting which facts carry over | 8/24 | **11/24** | 4/16 | 6/16 |
| Groups and parallel lists | 21/24 | **24/24** | 11/16 | 15/16 |
| Conversational replies | 14/24 | **17/24** | 6/16 | 9/16 |
| **Overall** | **54/96 (56.3%)** | **75/96 (78.1%)** | **26/64 (40.6%)** | **45/64 (70.3%)** |

An exact turn requires every intended report and withdrawal with the right speaker and no extras. A correct answer can hide an incorrect update. The new model recovered **120 of 143** expected updates, with **5 extra** per run. The baseline recovered 96 with 5 extra. Exact answer accuracy rose **21.9 percentage points**. A paired bootstrap of whole scripts gave a 95% interval of **+12.5 to +33.3 points**. This small, constructed set explores specific failure modes. It cannot estimate performance across unrestricted conversation.

### How much did learning contribute?

| Same scripts and checkpoints | Correct answers | Exact turns |
|---|---:|---:|
| Frozen 1.8 | 270/480 | 130/320 |
| New parser, reuse only the last candidate | 370/480 | 220/320 |
| New parser, reuse all available candidates | 375/480 | 225/320 |
| Learned selector, clear addresses at every new turn | 375/480 | 225/320 |
| **Complete 1.9** | **375/480** | **225/320** |
| Supply the labelled updates directly to the same grid | 480/480 | 320/320 |

The new language handling accounts for most of the measured gain. **Copying all candidates tied the learned selector** on these conversations. Removing cross-turn reuse also tied it. The perfect result with labelled updates points to interpretation as the remaining bottleneck on these scripts.

A [separate diagnostic](results/scope_checks.csv) tested whether changing just the wording could change the selected fields. Each trial combined two of colour, city and job, then asked for both, the former, the latter, one named field or an absent field. All three questions had to be right, including any that should return Unknown. Across 72 constructed examples and five checkpoints, 1.9 passed **360/360**, compared with 120 for last-only, 60 for copy-all, 210 for same-turn-only and 60 for 1.8. These cases directly exercise the selection rules used to generate training labels. They were designed after evaluation and give no independent evidence of general conversational ability.

The [controlled language tests](stress.md) also cover negatives, changes of speaker, disagreements and corrections. Across five runs, 1.9 reproduced every intended report on 1,020/1,020 trials compared with 600/1,020 for 1.8. On the six older regression sets it gained 32 correct answers across 2,160 question outcomes and lost none.

## What still goes wrong

- **Named comparisons.** In “Mara trusts Ivo and follows Zita” followed by “Orla follows the same person as Mara,” 1.9 incorrectly records Mara as Orla’s target. The intended target is Zita. A useful next experiment would resolve the named reference and look up that person’s matching field before writing anything.
- **Unrelated words can block a valid claim.** “Before I forget, Lúcia works as a pilot, and so does Bram” triggers the withdrawal guard. Bram’s job stays Unknown. Other failures include yes/no replies and corrections that leave out the name or job.
- **Group size and ambiguity.** “They both” can apply to three previously grouped people. The system sometimes fills in a fact when it should ask which people the speaker meant.
- **Finite memory.** Six fields cover four colours, four cities, four jobs and one target each for trust, help and following. The grid can hold 16 names including targets and eight speakers. Each speaker has one current value per person and field. Later reports from that speaker replace earlier ones. Different speakers can produce Conflict. At capacity, individual writes can fail after an earlier part of the same turn was accepted.

[Question outcomes](results/answers.csv) · [Expected and actual updates](results/sentences.csv) · [Parser decisions](results/decisions.csv) · [Scores and paired intervals](results/scores.json)
