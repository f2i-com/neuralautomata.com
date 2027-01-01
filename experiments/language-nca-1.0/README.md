# Language NCA 1.0

**Can a language model follow a fact that changes after training?** On a short, familiar question, yes. In this experiment the model learned which records to write and which fields to read. A dictionary preserved the facts. The neural grid lost the distinctions between the cities.

[Open the offline lab](viewer/Language%20NCA%201.0.html) · [Try the text console](REPRODUCE.md) · [Model card](MODEL_CARD.md) · [Data](DATA.md) · [Experiments and controls](STORE.md) · [Run ledger](results/jobs.json)

![Live two-step question, source evidence, checked reply and two memory readers](viewer/preview.png)

## Try changing Alice’s city

> Mia: Lance trusts Alice.
>
> Mia: Alice lives in Perth.
>
> User: Where does the person Lance trusts live?

The learned decoder issued two writes. After clearing attention, the question produced `READ Lance trusts city STOP`. The first lookup returned Alice, which selected the next address. The exact-store draft was **Alice lives in Perth.** Choose **Change city** and it becomes **Alice lives in Hobart.** Choose **Remove fact** and the checked reply becomes **I don't know.** Restore the original and ask whom Lance trusts. His trust record still points to Alice.

The grid returned Unknown at the first step in all three branches. Switch to **Cell grid** to inspect the writes, the read and all 32 channels. The browser replays a fresh episode for each branch. The [console](lnca/chat.py) also accepts sequential reports. The model weights stay fixed. The name registry, speaker IDs, valid action grammar, memory executor and checked reply template are programmed. The learned path does not call either Recall English parser.

## How far does the reader generalise?

The portable 1M pilot tied the longer raw 1M run on validation pairs and won the prespecified trace tie-break. No 1M candidate met the 85% dialogue grounding floor. The [selection record](results/index.json) flags this checkpoint as a demonstration. It was chosen on validation before its held-out run. The other model sizes remain outside the browser. Click **Scaling** for separate validation results.

The [test](results/memory/pilot-1M-swapped-11-base/test.json) contains 600 fictional worlds, 100 per depth. Each has five branches. One point requires **both** the original and the edited answer to be right. All branches share a question and a random name registry. Each question starts without earlier utterances or attention caches. [Per-world outputs](results/memory/pilot-1M-swapped-11-base/test.jsonl.gz) include predicted writes, source traces, plans, raw drafts and controls. The 3,000 questions are correlated within worlds.

| Number of reads | 1 | 2 | 3 | 4 | 5 | 6 | Total |
|---|---:|---:|---:|---:|---:|---:|---:|
| Predicted plan, exact store | 96 | 95 | 97 | 0 | 0 | 0 | 288/600 |
| Supplied correct plan, predicted writes, exact store | 96 | 95 | 99 | 98 | 97 | 98 | 583/600 |
| Predicted plan, grid | 0 | 0 | 0 | 0 | 0 | 0 | 0/600 |

The training generator used one to three fields. The portable model got 288/300 edited pairs right at those depths, and none beyond them. It predicted the full correct field sequence on 298/600 worlds. Supplying just the correct writes raised 288 to 298. Supplying just the correct plan raised it to 583. This separates a depth limit in question planning from loss of the records themselves. The original paired score was 48.0% with a 95% whole-world bootstrap interval of 44.0–52.0%. The combined fallback got 182/600. It retried Unknown answers and retained incorrect conflicts.

A supplied plan is privileged. It tests what happens if the reader knows the address sequence. The independent reference routine also checked all deterministic paths. The named-entity pool and the graphs were generated after the model freeze. The generator deliberately reuses some familiar wording. Each decoder has a fixed vocabulary of fields and possible attribute values. These measurements do not estimate open-domain reasoning.

## Does the grid add anything?

The [one-record control](results/memory/pilot-1M-swapped-11-base/diagnostic.json) varies four cities, four sources and twelve person slots, with the correct operation supplied. The dictionary scored 192/192. The grid reported Conflict on all 192 trials at seven ticks. Reading the input cell at the same elapsed time did not rescue it. For the same address and source, changing only the city changed an input-cell channel by at most 0.000368 after seven ticks. The largest difference at the output was approximately 0.00000000745. The signal had become extremely small before the answer was decoded. This finding is specific to this update rule and training schedule.

With a supplied correct plan the four main models each got 600/600 paired answers from their own predicted writes. The same one-record probe tried one, four and fourteen ticks, erased state, shuffled evidence and blocked output. The browser checkpoint also followed a change from Alice to Dana with both destinations already present on 32/32 paired trust graphs using the exact store. The grid succeeded on none. The [hybrid controls](STORE.md) test earlier Recall readers separately. Their hand-written decomposition and pending links are excluded from the new decoder scores.

## Language, meaning and conversation

All four main runs below started from scratch, used seed 11 and consumed 128 million input positions apiece. Lower validation perplexity indicates better next-token prediction. Grammar uses 96 minimal pairs. The edited-pair column uses the exact store. The conversation panel scores both the requested address and the answer across 100 synthetic dialogues. Each grid got zero edited pairs right. On the dialogue panel the grids made no positive claims and scored 25/400 from disputed answers.

| Model and text | Validation perplexity | Grammar | Held-out edited pairs | Grounded replies | Correct before and after a correction |
|---|---:|---:|---:|---:|---:|
| [1M raw](results/memory/main-1M-raw-11-base/test.json) | 161.46 | 41/96 | 296/600 | 225/400 | 0/100 |
| [1M reassigned](results/memory/main-1M-swapped-11-base/test.json) | 161.57 | 40/96 | 253/600 | 250/400 | 5/100 |
| [10M raw](results/memory/main-10M-raw-11-base/test.json) | 64.19 | 64/96 | 264/600 | 271/400 | 62/100 |
| [10M reassigned](results/memory/main-10M-swapped-11-base/test.json) | 64.81 | 62/96 | 281/600 | 236/400 | 33/100 |

**Did swapping facts help?** The effect depended on the task and size. It changed edited-pair accuracy by −7.17 percentage points at 1M and +2.83 at 10M. See the [paired differences](results/memory/paired.json) and [language intervals](results/language/paired.json). The resampling units are worlds, lexical frames or articles. There is only one training seed. The 10M raw model got 24/24 direct agreement items right, but just 4/24 with an intervening noun. Its reassigned counterpart scored 24 and 2 respectively. There is no consistent grammar gain.

**What failed in conversation?** In one [pilot dialogue](results/conversation/worlds.jsonl), “I got it wrong, Kiano lives in Darwin” elicited a clarification action. The old Perth record survived and the reader repeated it. All four pilots missed this example. The [10M raw model](results/conversation/main-10M-raw-11-base.json) gave the best dialogue score, yet retained 38 stale answers after corrections. The [10M reassigned model](results/conversation/main-10M-swapped-11-base.json) retained 67. No independent human ratings were collected.

**How much evidence did the model need?** In a smaller [post-freeze test](results/notes.json), the portable reader plus exact store got the original, explicit correction, dispute and unanswered question right in all 32 generated worlds. Only the names and assignments varied. The SQLite restart and term definition checks used supplied events. The technical [documentation exercise](TECHNICAL.md) is a separate retrieval demonstration. None of these establishes free-form knowledge acquisition.

**Which model would we use?** The 1M pilot is small enough to run offline and makes it easy to see the failure boundary. The 10M raw model is the better candidate for more dialogue experiments. None passes the grounding floor. The next experiment should teach the model to repeat a read instruction at new depths while separately verifying that a single city survives a grid write. Scaling alone did not solve either problem.

## Scope and reproduction

The [training ledger](results/jobs.json) contains four short pilots and four of 42 main runs. The pilots used 7,697,152 positions each. The combined total was 542,788,608 positions. The five larger architectures passed the [tensor census](results/census.json) without a training run. Six additional training controls are queued. All raw corpora, generated databases and optimiser checkpoints stay outside the portable package. The browser includes its actual weights and tokenizer.

The [10M packing probe](results/pilot-10M-swapped-11-base-ternary.json) reduced the pilot checkpoint from 40,118,549 to 7,680,790 bytes. It unpacked to 40,103,168 bytes of FP32 tensors before inference. Correct plan counts stayed at 104/240 on that small reassigned pilot. The [raw pilot](results/pilot-10M-raw-11-base-ternary.json) went from 110 to 114. These are post-training weight conversions with no evidence of a runtime speed advantage.

[Reproduction guide](REPRODUCE.md) · [Model design and limits](MODEL_CARD.md) · [Raw data provenance](data/provenance.json) · [Browser guide](viewer/README.md) · [Dialogue evidence](results/conversation/) · [Archived writer comparison](results/writer.json)
