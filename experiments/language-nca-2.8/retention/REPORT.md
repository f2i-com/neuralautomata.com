# How much can the personal model keep?

The model learned regular patterns more readily than arbitrary associations. At 1,000 lessons, the frozen readout remembered 59.3% of the arbitrary actions. The approved text still let the application choose every original action correctly. The most important regression was a loss of useful transfers to reworded everyday sentences.

## What changed when we added the 2.8 wording check?

Each figure below pools three runs of 1,000 lessons before correction. Each run had a different insertion order. The same examples recur across seeds, so the table counts decisions, not independent language families.

| Original or probe | Frozen 2.7 | 2.8 with identical weights |
| --- | ---: | ---: |
| Arbitrary originals, raw weights | 1,780 | 1,780 |
| Arbitrary originals, final action | 3,000 | 3,000 |
| Changed tense, correct personal action | 495 | 2,700 |
| Changed tense, incorrect personal action | 1,167 | 0 |
| Changed tense, correct final action | 776 | 2,755 |
| Everyday originals, raw weights | 3,000 | 3,000 |
| Everyday originals, correct personal action | 2,400 | 2,400 |
| Everyday originals, correct final action | 3,000 | 3,000 |
| Everyday rewordings, raw weights | 2,964 | 2,964 |
| Everyday rewordings, correct personal action | 1,800 | 0 |
| Everyday rewordings, correct final action | 1,800 | 600 |

On arbitrary originals the earlier gate contributed 885 correct choices. Exact approved text recovered 2,115 more. On changed tense the new matching rule can select an approved label independently of the weights. Both applications had zero personal activations for the 3,000 unrelated decoys in each corpus. These are easy negatives. They give little evidence about misleading near matches.

The second stream uses 200 venues, each crossed with five sentence patterns. For example, “Our event at the Elm library sold out” becomes “Every ticket to our event at the Elm library has been sold.” Venue and intent remain coupled in each probe. The raw classifier often recognised the response type from the common pattern. The new wording check rejected these larger changes. The 600 everyday rewordings still answered correctly came from ordinary conversation logic. This test supports caution in using the stricter check across all topics.

## Interference, revision and recovery

The [protocol](PROTOCOL.md) separates retention from exact recovery. Each stream contained 1,000 insertions, 111 revisions, 111 undo operations and nine evaluations. We supplied the 2.7 chat application with actual calls to teach, change and undo. Stable fixture IDs mapped to the returned record IDs. The account survived every operation. At 10 and 100 arbitrary cues, the raw learner returned all original actions correctly.

| At 1,000 arbitrary cues | 2.7 ridge | Single update | Random replay | Confusing replay | Full softmax rebuild |
| --- | ---: | ---: | ---: | ---: | ---: |
| Raw correct out of 3,000 | 1,780 | 917 | 938 | 957 | 909 |
| Earliest 300 correct | 175 | 83 | 113 | 118 | 78 |
| Latest 300 correct | 181 | 146 | 102 | 91 | 146 |
| Correct before, now wrong | 786 | 1,562 | 862 | 638 | 1,568 |

Forgetting is the positive part of best prior binary accuracy minus current accuracy, averaged over unchanged examples. A prior observation includes the measurement immediately after teaching. In the ridge column 786 of 3,000 actions were lost by this definition, a rate of 26.2%. Of the 300 present at the preceding size, 125 were lost. A learner that never got an example right cannot lose that example, which explains why low forgetting can coincide with poor accuracy. The exact dictionary alone matched all originals and none of the rewordings. Every learned control given the approved-text safeguard recovered all 3,000 arbitrary originals.

At 1,000 lessons we revised the oldest 100 per run. The raw ridge model recognised 179 of 300 arbitrary replacements and resurfaced 34 prior labels. The application returned all 300 replacements. On the everyday stream the raw model recognised 274 of 300 changes and resurfaced 26 old labels. The final controller got 238 of 300 changes right. In the other 62 cases the ordinary response to losing funding took priority over the new assignment. Reversing changes in reverse order restored every original ridge prediction, including its errors.

## Resource costs and a faster correction experiment

The softmax controls used the same 512 inputs, five output classes, unit learning rate and no tuning. Across one stream the single-update control made 1,222 updates. Each replay variant made 6,100 including 4,878 extra updates with a 64-item reservoir. One drew up to four peers uniformly. The other preferred the nearest different labels. Each rebuild started from zero with the active labels in first-teaching order, costing 702,520 updates overall. Replay controls trained on replacement targets and again on restored targets. Every control could consult the complete approved ledger during guarded scoring. The gate's original numeric thresholds were reused across score scales, so compare raw scores first.

Full 2.7 account snapshots with 1,000 cues took 2,316,995 to 2,333,695 bytes after undo in Node's V8 serialization. Per-process peak resident memory during capture was about 329–331 MiB, including runtime and imported models. The extra bounded buffer and weights took about 284 kB versus 21 kB for just the softmax readout. This excludes the shared ledger. Timings come from a Ryzen 9 9950X3D desktop with concurrent Node 24 workers. The softmax timing isolates training. Full application dispatch also validates, copies and stores the account.

**Follow-up experiment.** In [correction.cjs](correction.cjs), replacing only a label leaves the inverse covariance P unchanged. For a previously approved feature vector x, add Px to the new output row and subtract it from the old row. This requires exactly the same active examples and feature weights. Removing or changing a phrase still needs a separate operation.

At 1,000 lessons the median model-only edit took 0.205 ms over 1,200 revisions and undos. The median full model rebuild took 1,042 ms over 18 runs. Both measurements exclude text encoding and account I/O. Across 54 checkpoints the largest difference in weights was below 4.4 × 10⁻¹³. All 59,940 raw and gated decisions agreed with the rebuilt readout. This exploratory shortcut remains outside the default application. End-to-end gains and long-term rounding error require further tests.

## Deletion and verification

On independent branches, we removed the first, middle and last lesson, serialized the account, reopened it from disk and compared the surviving rows and both model matrices with a clean run that never saw those three lessons. Frozen 2.7 passed 18 branches at all three sizes. In 2.8, 12 additional branches at 10 and 100 lessons included a revised example and removed both versions. We rebuilt the replay controls from survivors and compared the buffer and weight digests. None of the post-deletion replies cited a removed source. The old application still proposed personal replies to 34 of 54 deleted cues through other lessons, exactly as in the clean controls. The 2.8 checks made zero such proposals in 36 trials. This tested manual lessons and serialized Node storage. It does not certify secure disk erasure or every browser recovery path.

Run the following from the experiment root with Node 24.

```sh
node retention/report.cjs check
node retention/run.cjs verify
```

The quick check verifies the released trace, stream fingerprints, loss formula, deletion checks and a label change against a fresh fit. The second command repeats the entire study. Set NCA_JOBS to a value between 1 and 6 to limit concurrency. The default is two. Scratch snapshots go under runs/retention. Allow several minutes and about 200 MB of scratch disk. Use the run subcommand instead of verify to replace the results.

[Aggregates](summary.json) report counts. [Individual traces](individual.json.gz) store one character per action in teaching order, indexed into each run's labels array. A dash means no personal selection and x means another conversational action. The current route shares the frozen raw readout. Probe scoring caches frozen embeddings, checks the original worker on the first and last example of every slice, and runs the actual reply path for all probes. Timings in [timing.json](timing.json) exclude neither runtime noise nor concurrent work. The timed cached scoring loop is a diagnostic for reproducibility, not an estimate of interactive latency.
