# Recall 6.1 · What changed when we trained the writer?

[Try it locally](http://127.0.0.1:4197/softn/#recall-six-one) · [Training and rerun instructions](README.md) · [Matched study](eval/README.md) · [Conversation probes](challenge/fresh/README.md) · [Offline player](PLAYER.md)

**The updated writer is much better at saying a fact that the graph has already resolved.** In Combined mode it answered both versions of 484 out of 500 synthetic factual pairs correctly, up from 72. After a reset it managed 72 of 75 hidden relationship pairs, up from one. Casual greetings improved too. Longer conversations and questions involving several plausible people remain unreliable.

## What the model actually said

The following exchanges were generated locally by the selected packed model. The user starters are editable. No assistant reply was supplied to the player.

> **You** · hey
> **Recall** · Hey there! How’s your day going?
> **You** · I went for a walk today
> **Recall** · That sounds nice! Where did you go?
> **You** · down to the beach
> **Recall** · That sounds lovely. What did you see there?

The development transcript (`robust-dev.log`) also shows “g’day mate” and a short exchange about a difficult day. These are deliberately familiar phrases. A second scenario tests the same question twice after changing a saved fact.

| Question | Before the approved move | After correction and reset |
| --- | --- | --- |
| Where does Mira’s friend live? | Leo lives in Perth. | Leo lives in Hobart. |

In both cases D followed Mira’s friendship with Leo, then retrieved Leo’s city. The generated sentence passed the evidence check unchanged. In the original demo the checker supplied the named subject for “It is in Hobart.”

## Same inputs, three checkpoints

The first pass fine-tuned the 49,750,400-parameter Recall Chat writer on explicit evidence, corrections, social dialogue and earlier practice questions. It learnt an effective shortcut. When a proof ended with the needed sentence, copying it often worked. Reversing the same evidence exposed the weakness. A second, exploratory training pass introduced reordered statements, distractors, negative questions, topic changes and rehearsal from earlier chat training data. **The demo uses the refinement.**

| Both answers must pass | Recall 6 | First 6.1 | Selected 6.1 |
| --- | ---: | ---: | ---: |
| A · Recent text, raw / 500 | 4 | 65 | 61 |
| B · Direct memory, raw / 500 | 8 | 90 | 86 |
| C · Visible graph, raw / 500 | 67 | 392 | 387 |
| D · Combined, raw / 500 | 72 | 491 | **484** |
| D · Checked / 500 | 500 | 500 | 500 |
| D · Direct after reset, raw / 25 | 4 | 25 | 25 |
| D · Hidden relationships after reset, raw / 75 | 1 | 74 | **72** |
| D · Ordered visible and reset evidence, raw / 200 | 5 | 198 | 190 |
| D · Same evidence reversed, raw / 200 | 5 | 28 | **156** |
| D · Candidate ranking / 500 | 236 | 218 | 206 |
| D · Sampled hidden paths / 225 world-seed pairs | 1 | 217 | 203 |
| D · Appropriate raw refusal or clarification / 12 | 0 | 3 | 4 |

The first checkpoint was slightly better on ordinary ordered pairs. The refinement lost 7/500 while gaining 128/200 on reversed evidence, a difference of +64 percentage points [57.5, 70.5]. It retained the main social cue score and improved topic-linked questions on a separate set. That trade-off motivated the choice. Candidate ranking declined. Scoring fixed alternatives and generating the reply from scratch are distinct tasks.

**Uncertainty.** Compared with Recall 6, the refinement improved D’s strict factual score by 82.4 percentage points [79.0, 85.8] and hidden relationship score by 94.67 points [89.33, 98.67]. Intervals use 10,000 paired resamples of worlds, with repeated seeds kept together. The refinement was motivated by a failure on this study. These are descriptive estimates on a reused synthetic benchmark, with no adjustment for model selection.

## What the checker contributed

Across D’s 1,000 factual questions, 972 raw responses passed the strict grader, 20 were ambiguous and eight failed outright. Ambiguities count as failures. The more conservative display checker accepted 809 drafts verbatim and rendered 191 from evidence. It requires an exact supported assertion or literal answer. A display correction never adds a raw pass. No stale or unsupported checked claims were flagged on scripted trials. Only 4/12 challenging requests elicited an appropriate refusal directly from the writer. The checker refused or clarified all 12.

The planner found the intended path for all 1,000 factual sides. A rule that always copies the final ordered evidence sentence passed 500/500 pairs. Even the refined writer reproduced that sentence verbatim on 809 sides. These questions therefore measure expressing resolved evidence under a narrow format. They do not establish that the writer can reason through arbitrary relationships. The key-value control also matched the cellular store on all three writers’ reset scores.

## Conversation beyond the main study

The 100-turn challenge (`challenge-refined/results.json`) used the real WASM decoder. A separate author froze it before seeing the training examples. Recall 6 and the selected model completed all turns.

- Recognisable greeting cues rose from 4/12 to 10/12. Broader social cues rose from 5/24 to 21/24. Three complete user inputs also occurred in adaptation. Removing them leaves 18/21 for each new writer. Cue matching is a lexical proxy. Human fluency and naturalness ratings remain pending.
- Strict raw factual pairs rose from 0/20 to 18/20. Checked pairs stayed at 19/20. The grader requires a short exact answer or a specific full statement, which can undercount paraphrases.
- On fresh two-turn conversations (`fresh/candidate/results.json`), the first and refined checkpoints asked a topic-linked question on 7/30 and 17/30 respectively. The new greeting cue score on this small set fell from 6/10 to 4/10. Topic words can be right while the response makes little sense.
- With three people competing for attention and no planner, the refinement selected only 12/30 correct facts, up from 11. Neither writer answered every question correctly in any of ten three-person groups. The raw model can change subjects, repeat itself or invent a detail. Use the approved evidence path for factual tests.

## Reproducibility and scope

Each writer completed 19,080 records across the 600-world comparison, including order reversals, controls, stress tests and open turns. Sampling added 900 replies per writer. The full benchmark held retrieval, prompts and the scorer fixed. Both trained exports matched the WASM decoder on 96/96 greedy smoke generations. The maximum refined candidate loss drift was under 0.000009. The app’s route check preserved all 4,880 main, stress and open writer inputs. No exact or normalised training-prompt overlaps were found in the main, control or stress rows. This check cannot rule out shared templates or exposure during original pretraining.

A separate replay (`selector-robust/results.json`) held the optional evidence selectors fixed across 10,800 generations per writer. With the reply-only selector, raw success moved from 82 to 293 of 1,500 matched world-seed pairs. With joint supervision it moved from 100 to 240. The learned selectors remain outside the app. Raw scripted replies, candidate scores and the 4,338 pending main-study review items for the selected writer are preserved locally. No human scores have been imputed.

Final comparisons (`eval/candidate/writer-comparison.json`) · Change from the first pass (`eval/candidate/vs-trained.json`) · Raw turns (`eval/candidate/main.jsonl`) · Copying audit (`eval/candidate/evidence-copy.json`) · Browser traces (`player/refined/browser.json`)

**Next test.** Teach the writer to bind a question to one of several plausible subjects, with distractors sharing the same relation. Evaluate on newly authored conversations and ask blind readers whether each follow-up is relevant, fluent and grounded. Keep the current checkpoints as controls.
