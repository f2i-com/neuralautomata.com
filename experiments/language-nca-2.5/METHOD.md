# Protocol and reproduction

## Scope

The base is the 2.4 main reader published at Git commit 72ff54bc0b21c0a1a6d5f9dcf95a4668fa4bfec8. It uses the 2.4 main event and attribution files. Earlier experimental readers and their results are preserved. This folder is a local development release. The only published version in this iteration was 2.4.

## What changed

The browser runs six FP32 classifiers on the CPU. The new speech head adds 18,681 parameters to the existing 50,717. Its 768 signed, hashed word and subword features feed 24 tanh units and nine logits for speaking, telling, hearing, believing, doubting, rejecting, suspending, blocked speech and other text. The input is the operator phrase. Names, answers and labels from the stories are absent from that input. A shared parser chooses candidate boundaries and roles and can veto blocked constructions.

Training used 11,640 generated phrases, 600 AdamW steps of batch size 128 and seeds 11, 23 and 47. Seed 11 was primary. Development used 1,552 variants of the same stems with different surroundings. The primary classifier got 1,494 right. Its 0.80 threshold accepted 1,378 predictions, of which 1,374 were right. This is a threshold-selection set. It does not measure open-domain accuracy. The controls replace only the speech decision. Even the learned condition keeps structural safeguards, candidate generation and question interpretation. Original weights and the writer remain unchanged. See [training code](fit.py), [primary fit](results/fit-11.json) and [logit parity tests](tests/reader.cjs).

The parser creates utterances with source, explicit listener, embedded layers, polarity and completion. It records explicit stances separately, superseding only a matching holder and claim. It limits recursive statement parsing to eight levels. The application resolves a subset of question shapes and retrieves the associated records. Each proof is tied to a document revision. Asserted facts still require explicit review. No user story or imported book is used to train the classifiers.

The first round froze the worker, scoring and independent sets before evaluation. Paths then added directed traversal within reports, distinction between an addressee and an overhearer, changes of mind across clauses and timing cues. It was tested against a newly authored reserve. The final conversation overlay addresses role nouns, simple distinct same-day clock cues and a lone overhearing reference with a unique earlier speaker. These final changes followed inspection of reserve errors. A hearing reference with multiple plausible earlier messages can remain unresolved. Partial chronology, multiple actions and free dialogue are still difficult. Standardized examples involve helping a named person. This does not model a person's private mental state beyond their stated position.

## Comparisons

An independently prompted author produced four variants of each family. Each passage starts a fresh state. Only text and questions enter the runtime. Exact means the expected action, complete unordered case-normalized value set and exact supporting sentence set. UNKNOWN requires empty values and evidence. An alternative sufficient proof can lose credit. Sets are synthetic and share their own author's wording. They are not representative samples of English.

| Primary comparison | Gained | Lost | Difference in percentage points | Paired 95% interval |
| --- | ---: | ---: | ---: | ---: |
| First 2.5 vs 2.4, 24 families | 241 | 4 | +61.72 | +52.86 to +69.79 |
| First 2.5 vs 2.4, 8 stress families | 69 | 1 | +53.12 | +37.50 to +66.41 |
| Paths vs frozen 2.5, 12 reserve families | 7 | 0 | +3.65 | 0.00 to +8.85 |

Intervals use 10,000 paired family draws with replacement, seed 2301. The few families and shared templates limit interpretation. All seven reserve gains came from two families. The reserve interval includes zero. The first main panel had 3 positive answers on 84 unknowns. Stress had 1 on 29. Paths had 6 on 42 in the reserve. The first round controls and both alternate seeds tied on exact totals. The lexical and learned controls also tied Paths. One stress question differed in the returned name between first-round controls even though both proofs failed.

See [first comparison](results/summary.json), [reserve comparison](paths/summary.json), [exposed replay](reader/study.json) and [older regressions](reader/regression.json). The latest reader reached 573/704 on the previous 2.4 event archive versus 520/704. It gained 54 and lost one. The lost case asks who a coach heard had helped inside a nested first-person quotation. The earlier examples, 2.3 events and older conversations held at 73/73, 551/704 and 994/1,370 respectively. Matching totals can hide changes to wrong answers. The JSON files preserve the paired results.

## Reproduce

Use Node 24 and Python 3.11. Verification of archived files and deterministic inference needs no package installation. The optional browser suite uses Playwright and browser binaries. Retraining additionally needs PyTorch. See requirements.txt. Run from this directory.

```sh
python -B verify.py
python -B verify.py --replay --browser
python -B rebuild.py
python -B bundle.py
```

The expanded replay checks the frozen speech arms, reserve and all 2,851 regression turns. Without sibling 2.3 and 2.4 readers, the package uses archived baseline predictions. In the complete source tree the respective replay scripts can regenerate them. The separate novel replay requires the two files described in [kit/README.md](kit/README.md). Run `python -B verify.py --novels` with them in place. The study pages work without those inputs.

In a disposable copy, `python -B fit.py` trains the three heads again. Training writes weights and timed fit metadata. Hardware and libraries may change the bytes. Preserve the original freeze files for comparison. The packaging script uses a manifest with deterministic ZIP timestamps. The archive excludes external books, transient runs, the supplied prompt, credentials and personal data.
