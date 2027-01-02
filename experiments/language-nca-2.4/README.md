# Language NCA 2.4

**Who did the work, and who said it happened?** Try the [main offline reader](Language%20NCA%202.4.html). No server or installation is needed. Ask one question at a time, select an answer to see its evidence, then edit the passage and replay the conversation.

[Explore 512 original turns](study.html) · [Explore the 192-question challenge](precision/study.html) · [Methods and verification](METHOD.md)

## Start with these examples

> Bea said Theo helped Iris. Ada and Finn helped Iris. Noor offered to help Iris.

| Question | Answer | Evidence |
| --- | --- | --- |
| Who actually helped Iris? | Ada and Finn | Sentence 2 |
| Who did Bea say helped Iris? | Theo | Sentence 1 |
| Who said Theo helped Iris? | Bea | Sentence 1 |
| Who offered to help Iris? | Noor | Sentence 3 |

Narrator-only evidence is the default. A report can support a question about the report. It cannot establish a completed action on its own. Offers, plans, attempts and promises also have distinct records. Selecting **Inspect** reveals the original tokens, proposed roles, source spans, scope prediction and final status.

The **Who helped Vera?** example preserves both Noor and Otis in passive voice. Change it to “Noor and Otis helped Vera.” Both names remain. In **A single word changes the evidence**, replace “offered” with “managed”. Noor joins Otis as a confirmed helper. Sydney and Hobart stay unchanged.

In **A bounded residence**, Vera lived in Perth from 2018 to 2023. The answer for 2019 is Perth. Her current address needs separate evidence. The experiment treats “to”, “until”, “between” and dash ranges as end-exclusive. “Through 2023” includes 2023. This convention is a benchmark choice because natural wording can be ambiguous. A year-only move triggers clarification for a question inside the year of the move. An undated “yesterday” receives no calendar year. Time handling is limited to the supported constructions.

## Results

The main test and stress test were written independently by an AI agent, with no access to the reader. The follow-up challenge came from another independent AI agent. These are synthetic English passages. A turn scores only if the action, full answer set and supporting sentence set all match.

| Set | 2.3 Routed | 2.4 | 2.4 lexical status | 2.4 learned status and roles |
| --- | ---: | ---: | ---: | ---: |
| Main, 384 turns | 198 | **367** | 367 | 277 |
| Stress, 128 turns | 54 | **82** | 82 | 76 |

The main improvement was 44.0 percentage points with a paired family-bootstrap 95% interval of +34.4 to +53.4. Stress improved 21.9 points with an interval of +13.3 to +30.5. Exact whole dialogues improved from 13/96 to 87/96 on the main panel and from 0/32 to 6/32 on stress. The 2.4 reader made no unsupported positive claims on the main panel and four on stress. It still missed 16 and 26 answerable questions respectively.

| Role | Main 2.3 → 2.4 | Stress 2.3 → 2.4 |
| --- | ---: | ---: |
| Who actually helped | 79 → 105 of 108 | 24 → 28 of 40 |
| Who reportedly helped | 8 → 74 of 80 | 4 → 12 of 20 |
| Who made the report | 3 → 48 of 52 | 2 → 12 of 24 |
| Who received help | 61 → 82 of 84 | 11 → 17 of 24 |

**The learned head showed no additional gain on these panels.** Both the first build and the lexical status control returned identical actions and answer sets on all 512 turns. The learned-only scope and direction control was particularly weak on attributed actions. Its single label cannot independently recover both the act of reporting and the status of the embedded action.

### An independent challenge changed the interpretation

We tested an alternative [Precision reader](precision/Language%20NCA%202.4%20Precision.html) after examining the first two sets. It adds nested speakers, exclusions and coordinated reference checks. It reached 382/384 and 108/128 on those now-exposed examples. On 192 fresh challenge questions, the original 2.4 reached **71/192**, Precision 69/192 and 2.3 Routed 32/192. Both 2.4 variants missed all 44 speaker questions on that set. The alternative remains experimental.

“Who spoke first?”, “Who made the joint statement?” and questions about a report inside another report expose the need for a separate speech-event model. The reader may also confuse loading with unloading when the same people help with both tasks. An explicit quote can be correctly withheld from storage while its attribution is still wrong.

## Five investigations

1. **Completion and roles.** Per-actor records and separate speech scopes fixed the active and passive Noor/Otis examples. The [recorded study](study.html) includes a word-change demonstration, flashback and lesson rollback.
2. **Time.** The [first time experiment](time/README.md) scored 368/384. Last mention scored 230 and chronological sorting scored 299. All 69 gains over sorting came from clarifying transition years. After correcting name masking, detached dates and relative order, the main package scored 384/384 and 32/32 probes. These are exposed regression checks.
3. **Unfamiliar wording.** The [operator tests](results/operators.json) compared 24 matched verb contrasts. Three contrasts collapsed to identical earlier token inputs. None shared a new character encoding. The learned policy got 281/288 turns and produced two false completions. The combined policy got 274/288 with zero false completions. Both abstained on all 24 arbitrary invented verbs. The spelling change alone could not supply an invented meaning.
4. **Session learning.** Choose **Teach**, preview “A daxed B means A helped B.” and confirm. Try “Iris daxed Ben.” Undo the lesson. The [original 24-term experiment](glossary/README.md) scored 383/384 after teaching versus 288/384 without lessons or with literal matching. Undo restored all original results and new sessions had no leakage. The main package also corrected “One day” being treated as a name and reached 384/384 in replay.
5. **Memory.** The [matched retrieval experiment](memory/README.md) reused a 2.2 checkpoint. Out of 192 original unique-key proofs, Graph recovered 192, one lookup 48, Grid 119 at zero updates and 99 at four, and the top-four Hybrid 181 at four. Supplied plans remove the language task. The graph remains the default.

### Which file should I use?

The top-level reader and runtime.cjs include the bounded-period fix. The [first frozen reader](viewer/Language%20NCA%202.4.html) is preserved for reproduction. The live website remains on 2.3. The first freeze and the main package obtained the same exact totals on the three language sets. [Main replay](results/main.json) · [Original regression report](REGRESSION.md)

Earlier panels still matter. The first 2.4 build scored 994/1,370 versus 1,003 for 2.3 Routed. It gained one and lost ten exact turns. On a separate 704 exposed event questions the result increased from 531 to 551. Review eligibility and question quality are distinct. Check the quotation before approving a fact. No command in a passage can confirm a lesson or approve a save. Saved claims remain local to the browser. Answers use the current passage.

The original 38-turn and new 29-turn companion files were unavailable. The [local checks](tests/examples.json) are a separate set of 73 questions over 23 passages. The main package passed 73/73 versus 55/73 for the first 2.4 reader and 48/73 for 2.3 Routed. Those are regression figures for these local examples only.
