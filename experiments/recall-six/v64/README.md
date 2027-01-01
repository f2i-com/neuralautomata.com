# Recall 6.4 · Local experiment

[Open the player](http://127.0.0.1:4204/softn/#recall-six-four) · [Player guide and timings](PLAYER.md) · [Reader study](parser/README.md) · [Paired comparisons](eval/README.md) · [Reproduce and roll back](REPRODUCE.md)

**Keep 6.3 as the default.** The new reader improved recall of changed wording, distinguished people from plans, and traced a borrowed object through a detour. The selected writer often followed a request to listen and improved on stories. It lost 38 net strict reasoning pairs. This is a limited English experiment using fictional examples. The app has no general knowledge service or remote model. It can give a fluent, wrong draft.

## Try the difference

In a fresh Combined chat, send “Will lives in Hobart. Bill lives in Darwin.” Ask “Where does Will live?” and “And Bill?” In this build both raw answers were correct. Inspect shows the exact supporting sentence. “Bill will move to Perth in May” describes a plan. His current address stays in Darwin. Review the first message to approve either person separately. Only B and D may retrieve an approved address after New chat.

Try **Just listen**. The writer replied “I’m listening. Take your time.” When asked for one idea after a rough day the draft suggested checking tyres. The instruction checker replaced that with a quiet break. Check both messages before judging the conversation.

Try **Who has the camera?**. A loan, handover and return are separated by other topics. The draft identified Bill after Tuesday. After Wednesday it produced “May the camera.” A question about the handover yielded “Because Will was bagged.” The graph supplied May and the torn bag from the original messages. Friday was only a hope. See the transcript in `development-final.jsonl` in the evidence bundle.

## What changed

The reader first identifies subjects, relation cues, values and dates in a clause. It keeps literal UTF-16 spans and resolves the subject before applying modality or negation checks. The small learned model proposes a frame and a conversational action. It cannot write to memory. Exact source matching, authority to use the information, ambiguity and revision checks still apply. A low-confidence reading can be declined. Explicit instructions take precedence over conversational predictions. A short action cue can enter B, C or D when it fits. Every repaired response is labelled, with the original draft available.

A gets only the recent transcript and unmodified question. B can use one direct approved field. C rebuilds temporary facts and transfers from user messages in this chat. D combines authorised facts and temporary evidence and checks revisions before display. The graph reads at most 64 prior user turns plus the request. A transfer can establish possession, never ownership. Corrections replace an event in the active chain while retaining its source. Conflicts, a missing link, cycles and an exhausted search stop the proof. Supporting causes require an explicit statement. This grammar handles a bounded set of event types.

The writer sees up to 12 exchanges, 160 total input tokens, at most 48 added evidence and action tokens on controlled runs, and generates up to 96 reply tokens. An oversized proof stays outside the prompt as a whole. Inspect shows the actual input. Only explicit approval writes a fact to a 64-key local cellular store. External snapshots are independent copies. Use fictional information.

## What the trials showed

The table gives local full measurements. The old writer with the new reader is a separate controlled swap. Comparable names require the right source sentence. Literal offsets raise the requirement further and were absent in 6.3.

| Test | 6.3 | New reader, 6.3 writer | 6.4 selected |
|---|---:|---:|---:|
| Strict Combined draft pairs / 500 | 455 | 455 | 417 |
| Checked Combined pairs / 500 | 500 | 500 | 500 |
| Changed wording drafts / 48 | 48 | 48 | 46 |
| Changed wording verified / 48 | 30 | 36 | 36 |
| Delayed facts verified / 18 | 17 | 18 | 18 |
| Displayed social questions / 40 | 38 | 33 | 29 |
| Fresh story draft pairs / 100 | 2 | 2 | 69 |
| Supported stories or correct withholding / 100 | 13 | 100 | 100 |
| Fresh wording verified pairs / 100 | 50 | 71 | 71 |
| Automatic intent proxy, displayed pairs / 100 | 33 | 67 | 65 |

Paired worlds require both sides to pass. The historical 6.2 draft target reproduced at 477/500. Against 6.3 the selected update gained one and lost 39, a change of −7.6 percentage points (95% paired interval −10.0 to −5.4). The checked score conceals this cost. Names with matching source text improved from 68 to 88 of 100 pairs. The candidate included literal offsets in all 88. All 24 withheld name sides involved accented forms. The reader alone raised verified paraphrases, with zero false verifications on this set. The neural parser added 21 checked pairs on the fresh wording task compared with turning it off.

The reader still needs work. Of 1,200 direct parser cases the combined reader attempted 366 and matched 313 exactly. After an initial result of 39 false current proposals on 1,719 guarded cases, a clause-level fix for negative contractions reduced the count to zero on replay. This check reused the cases that exposed the bug. The same selected weights were used in both runs. Do not interpret zero as a guarantee. The [reader report](parser/README.md) details the remaining 53 frame errors, coverage, threshold, parity and template reuse.

On the fresh social task all 60 listening replies repeated the same sentence. Only 3 of 20 displayed suggestions included a topic term. Forty of 200 intent turns needed a deterministic repair. Human review is pending. A lower question rate alone cannot establish that replies improved.

## Writer study

All weights started from the project's packed 49,750,400-parameter 6.3 writer. The separate 15,171-parameter reader was trained locally. The adaptation changed no tokenizer or architecture. Each arm used 62,720 generated pairs, 125,440 examples and exactly 1,075,200 supervised reply tokens per epoch, AdamW with peak rate 0.000026 and batch 112 for 2,240 updates across two epochs. Mixed rehearsal assigned 430,080 tokens to earlier reasoning and 215,040 apiece to entities and wording, intent and stories. New-only assigned 358,400 to each new family. Seeds covered both generation and fitting. The runs used original synthetic material. No private conversations entered training.

Selection used seed 641733, a separate 3,400-example development set and packed weights. We tested the unmodified parent and 15%, 25%, 35%, 50%, 65%, 85% and 100% of each update. The gates required retaining both old development pair and reply counts, all eight weekday probes and no unsupported room assertions. The mean over three new families broke ties in favour of the smaller change. The mixed 85% candidate won, with 733/800 earlier development pairs against 664/800 for the parent. This development improvement did not transfer. The test outcomes did not select another checkpoint. Per-update scores and hashes are in [writer.json](writer.json).

A **secondary sensitivity test** repeated both full updates at another seed. Neither seed was used to replace the frozen choice.

| Training seed | New only, strict raw / 500 | Mixed, strict raw / 500 |
|---|---:|---:|
| 641733 | 403 | 408 |
| 642101 | 387 | 416 |

Across both full updates rehearsal added 3.4 percentage points over new-only training (95% interval +1.1 to +5.6) and fell 8.6 points below the parent (−11.0 to −6.3). The secondary bootstrap resampled 500 worlds 10,000 times, keeping both seeds and both sides of a world together. Two seeds cannot establish reliability across training runs.

**Next experiment.** Use the frozen 6.3 writer with the new reader as the comparison. Build a new development set with unseen role reversals, saved paths and accents. Test whether preserving the parent’s answers during adaptation protects those skills. Measure suggestions against their actual topic and vary the listening examples. Collect the blinded ratings before making any claim about naturalness.
