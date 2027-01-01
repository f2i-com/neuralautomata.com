# Recall NCA 1.7

**Maël follows Davi.** Version 1.6 stored this particular sentence backwards. Version 1.7 reads “Davi is the one Maël follows” correctly across five checkpoints and leaves the opposite relationship unknown. Free conversation is still hard. On a fresh set of 60 questions, the mean score across checkpoints rose from **13% to 59%**.

[Open the offline lab](viewer/Recall%20NCA%201.7.html) · [Lab guide](viewer/README.md) · [Reproduce the results](REPRODUCE.md) · [Published 1.6](https://neuralautomata.com/experiments/recall-nca-one-six/)

![A transcript with a comparison of the 1.6 and 1.7 answers](viewer/preview.png)

## Try both directions

Enter just this line in **Edit text** and ask each question.

> Ken: Davi is the one Maël follows.

| Question | 1.6 | 1.7 |
|---|---|---|
| Who does Maël follow? | Unknown | Davi |
| Who follows Davi? | Maël | Maël |
| Who does Davi follow? | Maël | Unknown |

The middle question alone is misleading. Version 1.6 misread both the report and that question. The two mistakes cancelled out. In 1.7 the input becomes the directed fact **Maël → follows → Davi**. For incoming questions the output cell scans the requested field for each registered person. It returns every person whose winning answer is the requested target, in registration order. A disputed row contributes no confirmed match. The scores for different people are separate probabilities and need not sum to one.

Try a conversation with short replies, multiple facts and a correction.

~~~text
Ken: Where does Rosa live?
Maya: Perth.
Ken: What about Luna?
Maya: Sydney.
Jin: Hi! Rosa works as a nurse and helps Luna.
Maya: Actually, Rosa lives in Darwin.
~~~

Ask where Rosa lives, who helps Luna, or what Rosa does for work. The expected answers are Darwin, Rosa and nurse. A different speaker reporting Perth would produce Conflict. Opening **People & facts** lets you check the other fields.

## What changed

1. **Language.** A small neural network learns role order and the relation from 1,213 synthetic, name-free examples. It sees word presence overall and in spans before, between and after two name slots. Its 48 hidden units feed four direction scores and three relation scores. Punctuation and the number of arguments constrain which direction scores compete. The 18,727 parameters are trained on CPU. The exact target construction with two bare names and “is the one … follows” is excluded from training. Related constructions and the target problem were known during development.
2. **Conversation.** Explicit rules segment turns, expand some contractions, resolve some omitted subjects and pass limited context from a question to a subsequent short reply. A one-sentence mention can introduce a pronoun without writing a fact. The frozen 1.6 word network and its context rules handle ordinary attributes, some pronouns, corrections and withdrawals. This is a hybrid of hand-written language rules and learned decisions. It does not learn arbitrary English from raw chat.
3. **Memory.** The existing learned write/erase gates and value scorer are frozen. The 4 × 4 grid routes updates diagonally and mixes local evidence. A named report selects a person, field and speaker at the input cell. A live query takes seven ticks. The registry contains names. Answers come from the far cell, without searching the transcript. Erasing the grid removes both forward and reverse answers. The lab allows the last writes to settle before asking. Transcript questions set context without asserting their answer.
4. **Scope.** The lab has 16 person slots, including people used as objects, and eight independent speakers. Each speaker can supply one current value per person and field. The six fields are preferred colour (red, blue, green, gold), city (Sydney, Perth, Hobart, Darwin), job (baker, nurse, pilot, teacher), trusts, helps and follows. Use single-token names with initials capitalized. Accents, apostrophes and hyphens are supported. Words that look like vocabulary items can be ambiguous.

## How well did it generalize?

Each script panel contains 12 authored dialogues, five scored questions per dialogue and five paired checkpoints. The denominator of 300 counts repeated answers on **60 different questions**. Rejections count as errors. Correct Unknown and Conflict answers count as successes. All results below use the same sum-and-clip memory reader.

| Test | Frozen 1.6 | First 1.7 pass | Final 1.7 |
|---|---:|---:|---:|
| Earlier 1.6 development panel | 300/300 | 300/300 | 300/300 |
| Earlier 1.6 final panel, including Davi | 293/300 | 298/300 | 298/300 |
| First new panel, then used for revisions | 51/300 | 187/300 | 290/300 |
| **Second new panel, unseen at the final freeze** | **39/300** | **167/300** | **177/300** |

The two new panels were written by a separate agent without access to the code or results. They are synthetic challenge sets from the same author, with short scripts and a restricted answer space. Both models received the same lines in the same order. Version 1.6 expects a single sentence per turn and lacks reverse lookup. The comparison measures the complete systems, including segmentation and query handling.

The first panel exposed gaps around intervening comments, coordinated clauses and informal withdrawals. I revised the language rules and retained the [original run](first/english.json). Its revised 290/300 is an in-development score. The **second panel** is the estimate to use. The 46 percentage point gain over 1.6 has a descriptive 95% paired dialogue-bootstrap interval of +39 to +52.7 points. Resampling keeps each script’s questions and five seeds together. The later rule changes alone gained just 3.3 points on the second panel, with an interval of 0 to +8.3. Twelve conversations leave considerable uncertainty about other styles of conversation.

| Second panel | Correct 1.7 answers |
|---|---:|
| Role reversals | 48/75 |
| Multi-clause chat | 40/75 |
| Corrections and withdrawals | 55/75 |
| Mixed constructions | 34/75 |

**What still fails.** Of the 123 errors, 92 answers were Unknown, 10 were false conflicts, five were rejected and 16 gave another wrong answer. For example, “Eoin is followed by Cécile, with Akio following her” contains two linked facts. The lab misses who Akio follows. “Baran lives in Hobart, where he works as a baker” can also lose both facts. A withdrawal using “Strike my answer” left a dispute in memory. A high readout score only describes the evidence in the grid. It cannot certify that the input was understood correctly.

The controlled direction test crossed three relationships, six name pairs, both assignments of names and eight sentence forms. Each of the 288 statements was probed separately for the forward fact, the absent reverse fact and the incoming actor. All three were correct in **1,440/1,440** runs of 1.7. Frozen 1.6 got 852 forward answers and no complete triples. This was a development test. One reversed training label was corrected and the alternatives “person” and “one” were balanced before the final fit.

[New scripts](panel/dialogues.txt) · [Fresh replication](replication/dialogues.txt) · [Answers](results/questions.csv) · [Clause decisions](results/interpretation.csv) · [Direction probes](results/contrast.csv) · [Paired analysis](results/comparison.json)

## Memory experiments

**Keep sum and clip as the default.** In the lab’s **Readers** tab, change the speaker count, damage pattern and time since an edit. All three methods operate on the same evidence. During a shared change, the same mixtures can occur in several rows. Summing them can give strong support to both the old and new answers. When real dissent has been damaged, many weak reports can also supply genuine evidence.

| Fresh histories, five checkpoints | Sum and clip | Maximum | Scaled maximum |
|---|---:|---:|---:|
| False conflict during shared edits | 44.15% | 0% | 0% |
| True dispute recall after uneven damage | 84.65% | 79.17% | 82.44% |
| Stable controls | 100% | 100% | 100% |
| Average wait for sustained dispute detection | 9.98 ticks | 13.54 ticks | 11.41 ticks |

The paired interval for scaled maximum’s loss of real dispute recall was 1.17 to 3.23 percentage points. The optional motion detector scored 0.993 macro-F1 with the input cell visible, but its evidence head missed every empty-field case. It never overrides an answer.

- [Reader study](readers/README.md) covers frozen replay, agreement, transplant masks, selective damage, paired histories, diagnostic training, uncertainty and costs.
- [Identity tests](identity.md) cover reuse of person and speaker slots, pending reports, capacity, save/reload and all 855 checks.
- [Combined run](combined.md) puts correction, transplant, dispute, selective damage, withdrawal, 128 live questions and slot reuse into one session. All readers passed all 3,840 live questions across 35 sessions. The script uses 16 active people and one spare slot for a matched control. The browser remains at 16 slots.

The updated memory proposal informed these experiments. This study extends the multi-speaker tests. It does not rerun every historical 1.3–1.5 training experiment, train a new cellular rule jointly with the reader, or test unrestricted long-term conversations.
