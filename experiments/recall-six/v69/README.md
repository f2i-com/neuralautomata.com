# Recall 6.9 · Learning when to ask, listen or help

[Open the local demo](http://127.0.0.1:4210/softn/#recall-six-nine) · [Player guide](PLAYER.md) · [Conversation benchmark](BENCHMARK.md) · [Source copying](SPANS.md) · [Reproduction](REPRODUCE.md)

**Recall 6.9 predicts held-out language better and makes more appropriate choices on short conversational tests.** It still struggles to carry a natural conversation across multiple turns. The app can preserve exact spelling from supported evidence even when its writer makes a mistake.

## Try the three experiments

Choose **D Combined**. Each starter lets you edit the messages and inspect the draft.

1. **Share some news.** Try good news and a setback about the same hobby. Look for a specific detail in the reply. A suitable reaction can still be generic.
2. **Listen or help?** Ask Recall to listen, then request one suggestion and a follow-up question. Compare the same writer with response choice on and off. It may choose the same cue either way.
3. **Keep the accents.** Supply a friendship and then a city. Try asking while the city is missing. Check which words in the reply came directly from a user message. The copy switch uses the same draft in both runs.

The separate offline comparison page contains 704 pairs across six studies. Filter for cases only one version passed. The original test display preserves the first result. The final display includes a later correction for requests to pause. The unsupported-claim study scores only the display.

## Results

Each paired test requires success on both sides of a controlled change. Action selection and open conversation count single turns. These are automated checks. No independent human ratings have been collected.

| Measure | 6.8 | 6.9 |
|---|---:|---:|
| New conversation contrasts, writer draft | 52/128 | 68/128 |
| New conversation contrasts, checked display | 54/128 | 69/128 |
| Requested action selected | 88/128 | 106/128 |
| Open chat with own history, checked display | 12/40 | 12/40 |
| Main factual test, Combined draft | 487/500 | 487/500 |
| Main factual test, Combined display | 500/500 | 500/500 |
| Supported topic memory, draft | 77/96 | 78/96 |
| Exact spelling on new supported pairs, display | 40/80 | 80/80 |

**Conversation.** The new challenge produced 114 distinct displayed replies, up from 88, and one exact repeat from the dialogue history, down from five. Changing just the writer raised checked performance to 65/128. Changing only the reader raised it to 57/128. With both, 69/128 passed. Open chat with each model seeing its own earlier replies still passed only 12/40. In one unscored conversation the user asked about bread and received a question about baking. Related subjects can still get a generic answer.

**Response choice.** The 41,216-parameter classifier proposes an action based on the current message. The history-aware reader keeps control of factual requests, explicit boundaries and evidence. It can supply a short cue to the writer when confidence and context allow. On the 128 explicit action targets the classifier ran 120 times. The reader accepted its cue 98 times. Just 26 changed the previous cue or action. Selecting the right response type is only part of the task. Only eight of 32 new advice requests produced a passing display. A plausible sentence can be about the wrong activity.

**Copying.** The checker binds exact character ranges to a supported name, city or missing link. On the new challenge the previous version already matched all 80 answerable pairs after Unicode normalisation. The improvement to 80/80 on exact spelling restores the original character sequences, including separately stored accent marks. Both versions withheld the answer on all 80 unsupported pairs. The new writer alone still used “lives in” on 98 of 160 unsupported turns. On the earlier accented examples the draft fell from 14 to 12 of 32 exact pairs, with 38/64 individual answers exact in both versions. The app displayed all 32 correctly in each version.

**Memory.** Checked supported and unsupported topic results remained 96/96 and 64/64. Unsupported topic drafts still passed zero pairs. Source lookup, checking and clarification are essential. Evidence must come from supported user statements. The classifier and copy stage do not write new facts.

## What changed after testing

The frozen 6.8 conversation challenge regressed from 95 to 78 of 128 draft pairs and from 123 to 84 displayed pairs. The new writer asked a question after an explicit pause in all 32 Echo pairs. It did improve from zero to 23 draft pairs on suggestions versus listening. Some older instructions and factual controls also regressed, as documented in the benchmark.

We added narrow display checks for pausing, asking without advice and reversing a possessive when the writer echoes the user's own phrase. A separate replay of 3,720 app turns changed 41 displays and seven additional origin labels. It restored all 32 Echo pairs and nine earlier Interrupt pairs. The final older conversation display reached 116/128. The new conversation challenge, open chats, factual pairs and all drafts were unchanged. The possessive correction was exercised separately in the browser. These are targeted post-study repairs and need fresh evaluation.

## Data and language prediction

This is a continuation of the project's own 249,073,920-parameter ternary writer. The 6.8 full-precision state reproduced the earlier export exactly. The new run used one seed and all 1,948 planned updates. Its 196,945 examples include 125,135 multi-turn examples, 18,856,121 tokens and 6,936,502 supervised targets. The previous run used 8,430,013 tokens and 1,728,573 supervised targets.

| Training source | Examples |
|---|---:|
| Filtered dialogue from the local diffusion-chat files and conversation shard | 101,000 |
| Local FineWeb and Cosmopedia passages | 18,000 |
| Earlier Recall exercises | 44,745 |
| Newly authored response-choice lessons with generated variations | 33,200 |

Of the local dialogues, 52,554 had input token sequences absent from the 6.5–6.8 chat training files checked. The other 48,446 rehearse earlier inputs. Identical prompts, shared wording and exposure during earlier pretraining are different questions. Some local files include distilled conversations. No external model supplied weights for this run. The source pool, private token files and full-precision states stay local.

Lower perplexity indicates better prediction of the reference text. The original chat set improved 4.54%, with a paired bootstrap interval of 3.70% to 5.41% lower. The other four sets improved too. The estimates reflect case sampling for a single training run. The training size, example mixture and response labels all changed, so we cannot isolate how much of the gain came from data volume.

| Held set | 6.8 | 6.9 | After filtering overlaps, 6.8 → 6.9 |
|---|---:|---:|---:|
| Original chat | 23.336 | 22.277 | 23.336 → 22.277 (102) |
| Earlier dialogue | 4.992 | 4.897 | 5.672 → 5.556 (293) |
| Additional chat | 5.622 | 5.480 | 6.228 → 6.071 (327) |
| Cosmopedia | 25.359 | 24.694 | 25.748 → 25.074 (488) |
| FineWeb | 34.743 | 33.919 | 34.801 → 33.978 (505) |

The last column removes matching targets, shared 13-token passages and matching normalised chat prompts found across the four recent training files. Counts in parentheses are the retained examples. The original language protocol excluded one additional chat row for a length or special-token constraint. The separate benchmark audit found no exact or normalised full-prompt matches for 5,707 distinct input sequences. Templates and related examples still recur.

## Verification and next step

The main study contains 23,320 records. The WASM decoder agreed with the reference on all 256 greedy selections across 1,048,576 logits. It reproduced the 25 sampled benchmark responses and 14 copying responses. The 56,737,269-byte SoftN app includes the packed 62,546,944-byte writer and ZIPP decoder. Runtime memory is higher than download size. The player guide covers offline tests and current limitations.

The next useful test is to keep the language data fixed and train the writer to ground a single suggestion in a particular object or action from the user's message. Compare against this build on unfamiliar activities, held-out multi-turn conversations and blind ratings. Judge relevance and repetition separately. The blind packet contains 552 side-by-side comparisons and 2,400 single replies. This is a local research build. Public redistribution rights for the training mixture and model have not been established.
