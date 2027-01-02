# Language NCA 2.3

**Who actually helped?** An offer, a plan and an action can involve exactly the same people. This experiment asks which of those claims the passage supports and when it happened.

[Try 2.3 Routed](routed/Language%20NCA%202.3%20Routed.html) · [Explore its 192 fresh questions](routed/study.html) · [Open the original 2.3 reader](viewer/Language%20NCA%202.3.html) · [Compare 512 original test turns](study.html)

Both HTML readers run offline. Open a downloaded file in a modern browser. Click a timeline entry to see the evidence and model score. Edit a sentence and replay the questions to see which answers change. In the opening example, try deleting only the sentence about Theo.

| Question | Opening answer | Evidence |
| --- | --- | --- |
| Who offered to help Anya? | Dev | Dev offered to help Anya. |
| Who planned to help Anya? | Mira | Mira planned to help Anya. |
| Who actually helped Anya? | Theo | Theo helped Anya. |
| Where does Anya live now? | Perth | Anya lives in Perth. |
| Where did Anya move to? | York | Anya moved to York years ago. |

After deleting Theo’s sentence the action becomes unknown. Dev and Mira still have their separate roles. An old move by itself does not locate Anya today.

## What improved

We trained a 9,528-parameter event classifier on anonymous clause structures and integrated it into the local 2.2 Preview reader. The original version improved on new event questions but took over some questions that the earlier graph handled better. A second version, **Routed**, retains the same weights and gives ordinary graph questions and contextual references a more selective path.

A correct turn requires the exact action, the full set of answer values and the supporting sentence numbers. An unknown answer must have no values or evidence. The three independently authored sets are synthetic English. The authors were separate AI agents given the task and label definitions. No human evaluation is claimed.

| Set | Questions | 2.2 Preview | Original 2.3 | 2.3 Routed | Lexical control |
| --- | ---: | ---: | ---: | ---: | ---: |
| First panel | 384 | 203 | **278** | 324* | 277 |
| Stress | 128 | 57 | **76** | 83* | 78 |
| Fresh reserve | 192 | 76 | 106 | **124** | 129 |

Bold indicates the reader being tested at that freeze. The * marks retrospective diagnostics. We examined panel and stress failures before changing the routing. The lexical control replaces only the learned status decision and uses the matching routing for each freeze. With the revised routing its retrospective scores were 323 and 85. The two studies expose individual decisions, including failures.

**The system improved. The added value of the learned status classifier is unresolved.** On the fresh reserve, Routed gained 54 exact turns over 2.2 and lost six. Its 25.0 percentage point gain has a family-resampled 95% interval of +15.1 to +35.4 points. Against the matching lexical control, it gained five and lost ten, a difference of −2.6 points with an interval of −6.8 to +1.0. Only 12 reserve families contribute to those intervals.

| Fresh question type | 2.2 Preview | Routed | Lexical control |
| --- | ---: | ---: | ---: |
| Offer | 6/24 | 13/24 | 16/24 |
| Intention | 7/24 | 15/24 | 18/24 |
| Completed help | 8/24 | 15/24 | 16/24 |
| Visit | 9/24 | 14/24 | 14/24 |
| Destination | 14/24 | 18/24 | 17/24 |
| Origin | 14/24 | 16/24 | 16/24 |
| Historical home | 4/24 | 13/24 | 13/24 |
| Current home | 14/24 | 20/24 | 19/24 |

Routed returned a positive answer in 6 of 66 reserve questions with no supported answer, down from 17 for Preview. On the 126 answerable turns it missed 45, compared with 67 for Preview. It solved 10 of 48 whole four-turn stories, compared with two for Preview. Overall it gave 17 incorrect positive answers, including partial answers.

There is a cost to the greater coverage. Compared with original 2.3 on the reserve, Routed solved 19 additional turns and lost one, but gave 17 incorrect positive answers versus 13. On 1,370 older turns the results were 1,000 for Preview, 935 for original 2.3 and 1,003 for Routed. Routed gained 38 and lost 35 versus Preview. Its five-set total conceals a loss of ten on the 2.0 archive and two on the 2.1 movement set. See [original regression details](REGRESSION.md) and [Routed regression details](routed/REGRESSION.md).

## What the network learned

On 64 independent clauses with the two names supplied, the primary network got 52 right, the two other runs got 47 and 52, and simple lexical rules got 51. The primary classifier recognised all eight historical clauses and five of eight completed actions. Only three of eight reported claims were recognised. This small diagnostic removes question interpretation and name detection. [Inspect all predictions](probe/results.json).

The main comparison tests a hybrid reader. English word normalisation, entity spans, event roles, time checks, question routing, consistency checks and reply templates all affect the result. This experiment uses a document graph, XDB review and small neural heads. It does not test cellular propagation or demonstrate an advantage for cellular storage.

## Remaining limits

- “Iris was helped by Bea and Theo” returned only Bea. Missing a second person counts as wrong even when the cited sentence is right.
- A childhood home question sometimes received the destination of a different move. The time cues do not form a complete chronological model.
- The original scope check could read the name Will as a modal verb. Routed masks detected names for that check. Unknown names, references and less familiar wording can still fail.
- The score is conditional on the clause that was extracted. It does not measure the truth of a claim, the accuracy of the roles or the reliability of the full answer.
- Eligible facts require explicit review. Plans and offers are passage-only. A historical move can be saved as a historical move. Reread the quotation before saving anything. Both builds use the 2.3 storage namespace on a shared origin. Answers use the current passage. Browser storage persistence for local files varies.

The next experiment should train on coordinated actors and attributed speech, especially contrasts like “Bea helped”, “Bea said Theo helped” and “Bea and Theo helped”. Hold out entire grammatical constructions and compare against the same lexical control on fresh families.

[Method and reproduction](METHOD.md) · [First freeze](results/freeze.json) · [Routed freeze](routed/results/freeze.json) · [Original summary](results/summary.json) · [Routed summary](routed/results/summary.json)
