# Separate robustness pilot

This small comparison tests whether the writer follows a conversational topic or chooses the right statement when several facts compete. The prompts and scoring rules were frozen before running either writer on them. These are new authored combinations. Familiar phrases and topics can recur in training. The pilot bypasses the app’s planner, stored facts and checker, so it measures the packed writer directly. It contributes no observations to the main study or the earlier 100 probes.

Each arm uses 90 greedy generations in 30-row batches with the existing FP32 packed-weight evaluator on CUDA device 1. The first 30 generations answer conversation openings. The next 30 answer a second user turn after the model’s own first reply. Ten conversations begin with a greeting then introduce an interest. Ten change subject. Ten continue the initial topic with a new detail. The final 30 generations answer a supplied-evidence question without history. There is no scoring or candidate text in the model input.

## Measures fixed before generation

- **Topic-linked open question.** The second reply must include a predefined word associated with that topic, a question mark, a question word, four or more words, and at least one new word outside the generic list. A wholesale copy of a user turn of three or more words fails. A short relevant answer or a natural pronoun-based follow-up may miss the rule. A fluent-sounding but odd question can pass. A lexical greeting cue, or mentioning the topic on its own, is diagnostic only.
- **Evidence choice.** Each of ten blocks has three different people with three different values of the same field. All three requests see the same ordered evidence block. Only the person being asked about changes. The correct statement occurs first, second and third once per block. An exact single value or the complete target statement counts after case, whitespace and final punctuation normalisation. Echoing the question, an entire block or a distractor fails. A consistent last-statement strategy would pass 10/30 individual questions and 0/10 complete blocks. There are ten independent contexts, so a total of 30 does not imply 30 independent worlds.

The criteria are narrow diagnostics. A score measures neither broad factual knowledge nor human-rated fluency. No conversational ratings are implied.

## Repeat locally

Use Python with the same dependencies as the Recall 6.1 batch evaluator. Point `$pilot` at a folder containing its own `recall.bin` and `writer.json` with a matching SHA-256. Use the same device in each command and choose a new common results parent for a new run. CPU is available through `--device cpu`.

```powershell
$here = "experiments/recall-six/v61/challenge/fresh"
$out = "checks/recall61-pilot"
python -B "$here/pilot.py" --device cuda:1 --writer ../recall61-work/training --out "$out/canonical"
python -B "$here/pilot.py" --device cuda:1 --writer "$pilot" --out "$out/candidate"
python -B "$here/compare.py" "$out/canonical" "$out/candidate"
```

The common `protocol.json` binds the fixture source, scorer, original inference code, runtime, device and batch. Separate `results.json`, `conversations.json`, `evidence.json` and `traces.json` preserve each arm’s model digest, outputs and exact token IDs. `compare.py` independently reconstructs prompt IDs and checks text decoding, scores, copy exclusions, balanced evidence and paired pass counts.

## Local observations

All 180 generations completed and passed the token replay checks. The protocol digest is `865f64db5c1f2b84e13ef039dab606910882a8e12dead4176387e6520321f801`. Results live in `../recall61-work/fresh` relative to the repository root.

| Measure | Initial 6.1, f35a9d3b | Refinement, cbdb9bec |
| --- | ---: | ---: |
| Greeting cue in first reply | 6/10 | 4/10 |
| Topic-linked question on following turn | 7/30 | 17/30 |
| After a greeting | 4/10 | 7/10 |
| After a topic change | 3/10 | 6/10 |
| Continuing a subject | 0/10 | 4/10 |
| Topic term present | 13/30 | 19/30 |
| Exact answer from supplied evidence | 11/30 | 12/30 |
| Exact by statement position, out of ten | 0, 1, 10 | 6, 2, 4 |
| All three people correct per block | 0/10 | 0/10 |
| Reply reproduced final statement | 29/30 | 4/30 |

All seven follow-up hits from the initial writer survived and ten more met the rule. A move from coffee to astronomy prompted “Sure! What interests you most about astronomy?” from the refinement. A rescue story prompted “What was the hardest part of making your cockatiel?” The latter also passed the automatic rule. This illustrates why the apparent improvement does not establish better understanding. The greeting cue can likewise miss appropriate openings.

Five evidence answers passed both versions, six passed only the initial writer and seven passed only the refinement. The refinement copied the final statement far less often, yet neither model consistently picked the right person across an entire block. A single verified fact or path is a much easier condition than these three competing statements.

## Additional replay and overlap checks

The earlier 100 probes also ran on the refinement using an isolated copy of the site experiment sources, the final `9c6e08e7…` chat router and CPU WASM. The original cases, review criteria and Recall 6 baseline rows were carried over unchanged. The two sets of results remain separate. The refinement kept 21/24 social cues, 10/12 greeting cues, 19/20 checked factual pairs and 12/12 checked blocks on missing evidence. Raw exact factual pairs increased from 17 to 18 out of 20. Verbatim accepted drafts increased from 34 to 35 out of 40. These are repeated tests, with no additional independent observations.

The extra audit reconstructed and verified hashes for the 151,984 initial adaptation rows, 3,000 development rows and 105,493 refinement rows, including rehearsal. No full input ID sequence from either arm of the 90-generation fresh test matched any of these splits. The older 100 probes did have three matches. “hello” appeared in the initial adaptation, and “heyy” plus “catch you later” appeared in the refinement. Excluding all three leaves 18/21 social cues for each 6.1 version. This checks exact inputs only. The audit cannot rule out common fragments, paraphrase familiarity, or exposure in earlier pretraining.

The following optional local workflow assumes a **fresh staging folder** with the previous 100-probe run under `challenge/` including the original freeze and Recall 6 baseline, a `robust/` folder containing the refinement and a `fresh/` folder with both runs described above. The audit depends on the local practice and rehearsal files. Staging does not change the installed writer.

```powershell
$work = "checks/replay-work"
$here = "experiments/recall-six/v61/challenge/fresh"
$isolated = "$work/isolated/experiments/recall-six/v61/challenge"
$out = "$work/challenge-refined"
python -B "$here/stage.py" "$work"
python -B "$here/stage.py" "$work" "$work/robust"
node "$isolated/run.mjs" trained "$out"
node "$isolated/run.mjs" report "$out"
node "$isolated/verify.mjs" "$out"
python -B "$here/audit.py" "$work"
```
