# Frozen reference for Recall NCA 1.5

**The input corner won against the other fifteen cells.** Editing just that corner changed none of the immediate answers and all 192 answers after 64 quiet ticks. Editing every cell except the input had the reverse effect. Reversing both the memory links and message routes moved the long-term influence to the opposite corner.

These are new measurements on [the published 1.3 weights](https://github.com/f2i-com/neuralautomata.com/tree/c57b73d8667ca2716343639fe08d0f161c1a8646/experiments/recall-nca-1.3). They provide a control for the newer experiments. No training was done here.

![Source and inverse edits flip in opposite directions in both frozen networks](switch.svg)

## One fact replaced, fifteen preserved

Each entry counts trials where the target answered with the donor colour **and** all fifteen bystanders kept their recipient colours. Both seed-one checkpoints gave these same [measurements](transplant.csv).

| Edited cells | No extra wait | 64 quiet ticks |
| --- | ---: | ---: |
| None | 0/192 | 0/192 |
| All | 192/192 | 192/192 |
| Reader only | 0/192 | 0/192 |
| Input only | 0/192 | 192/192 |
| All except input | 192/192 | 0/192 |

Each checkpoint answered all 384 clean questions correctly. All 2,880 bystander answers per row and delay were correct. Each full-strength target switched once for the last two masks. The first change came after 11–18 ticks on Standard and 13–15 on Reset-trained. There were no reversions through tick 128. The chart shows the first 40 ticks.

We encoded 12 conflicting pairs with independent orderings. For pair c and identity i the recipient colour is (i + floor(c/3)) mod 4. The donor adds 1 + (c mod 3) modulo 4. [The generator](frozen.py) draws each successive descending Fisher–Yates shuffle from one 32-bit linear congruential stream seeded with 45291. Pair 1 gives Will red versus green and Bill blue versus gold. The cases share rotations, so counts are descriptive.

Every history has 48 word ticks and six quiet ticks. We then clear the fast key and travelling message everywhere. The operator knows the unit direction u for the target. For each selected cell, edit recipient matrix A using donor B with strength α.

~~~text
A′ = A + α u [uᵀ (B − A)]
~~~

This is an engineered intervention on a known address. The function receives no labels. Immutable inputs protect both histories. At full strength we checked the targeted projection against the donor, all orthogonal projections against their old values and every unselected cell for exact equality. The largest projection error was below 2.3 × 10⁻¹⁵. Swapping the whole bank instead gave 192 donor hits and **zero** preserved bystanders. Self-donation, zero strength and a wrong target each produced zero complete trials. See [the controls](controls.csv).

After a chosen delay each question gets a private branch and nine additional ticks for the name, “likes” and seven silent steps. The input keeps its own memory in silence. Downstream cells retain 75% and mix in 25% from their upstream neighbours. Explicit stepping and powers of that mixing matrix agreed within 5.4 × 10⁻¹⁵. Disabling memory exchange while keeping token relay flips the reader-only result to 192/192 at both delays. This explains the effect through directed copying. There is no evidence here of autonomous repair.

## Erasing whole cells

The [damage study](damage.csv) uses 24 balanced 16-person histories, 384 questions per measurement and eight waits from 0 to 128. Standard and Reset-trained each gave the following results after a one-time erasure.

| Erased | No extra wait | 64 quiet ticks |
| --- | ---: | ---: |
| Reader | 384/384 | 384/384 |
| Input | 384/384 | 96/384 |
| Every cell except input | 96/384 | 384/384 |
| Every cell | 96/384 | 96/384 |

At zero extra wait the erased reader had **100% relative memory error before probing**. It answered correctly because exchange continued during the nine query ticks. Clamping it to zero after every step kept performance at 96/384, the balanced four-colour chance level. The separately trained isolated model also stayed at chance after reader damage.

The sweep includes all individual cells, diagonals, 2 × 2 patches and random sets of size 1, 2, 4, 8, 12, 15 and 16. Seed 442190 samples at most 32 distinct masks per size and input-membership stratum. A mask bit at position i marks row-major cell i. Named controls may duplicate random selections. Permanent damage clamps after every step including the query. The frozen control turns off only slow exchange after encoding. The relay remains available.

Error is the norm of the difference from the time-matched intact bank divided by the intact norm, pooled over histories per cell. Orthonormal identity projections preserve this norm. The stable recovery fraction uses answers missed at zero wait as denominator and requires correctness at every sampled wait from the given point onward. Blank means no initial losses. Newly lost answers were correct at zero wait.

## Historical regressions

* **48 statements.** Give person i colour i modulo four, restate red for Will 31 times, then correct Will to green. After 64 quiet ticks Standard assigns green 99.7382% with processing intact. After a fast reset it assigns red 98.1451%. Reset-trained assigns green 99.8785% after that reset. [Full probability vectors](checks.json) retain unrounded values.
* **Six people.** The original 12-correction benchmark produced [2,858/2,880 Standard and 2,880/2,880 Reset-trained](reader_damage.csv) after reader erasure across five seeds. Both dropped to 720/2,880 with slow exchange off. The matched isolated model also scored 720/2,880.
* **Live dialogue.** Asking about four people in a cycle for 128 turns gave [1,424/5,120 correct](dialogue.csv) on Standard across five seeds, two identity cohorts and four colour rotations. Reading a temporary branch while advancing the permanent state in silence gave 5,120/5,120. That control also passed all questions with 15 revisions. Reset-trained managed 1,400/5,120 on the unedited live cycle, so its success after erasure did not make reads safe.

## Reproduce from this directory

Use Python 3.11 and NumPy, tested with NumPy 2.4.3. Run in the order shown. These scripts overwrite their own measured outputs, leave the frozen weights unchanged and require no network, GPU or external project.

~~~sh
python -B run.py
python -B figure.py
python -B damage.py
python -B legacy.py
~~~

[Provenance](provenance.json) records the original release revision, SHA-256 hashes of the source checkpoints, exact name and colour order and the browser script hash. The archive `weights.npz` contains the original tensors for seeds 1–5 of primary, retention and isolated. Computations here use float64. Optional checks against an original 1.3 directory use PyTorch and Node.js respectively.

~~~sh
python -B freeze.py ../../recall-nca-1.3
python -B browser_check.py ../../recall-nca-1.3
~~~

The first verifies the saved tensors and both JavaScript exports exactly. Only an explicit `--write` regenerates the archive. The second checks 768 clean answers and four correction probes against the original browser engine. The largest probability difference was 2.23 × 10⁻¹⁶ or less, with [zero ties or disagreements](browser.json). The original browser exposes no transplant operation.

### Reading the evidence

* `primary.npz` and `retention.npz` include shuffled orders, truths, clean probabilities and all 30,720 post-edit answers each. The `post_edit` axes are mask, wait, pair, target, queried person and colour. For every tick 0–128 and strength a, compute softmax over the final axis of `recipient_logits + a * source_difference` or use `except_source_difference`. Axes are tick, pair, target and colour. The case-1 Will deltas contain eight projection components per cell per tick. [Sweep](sweep.csv) and [switches](switches.csv) retain joint success and timing.
* `damage_*.npz` records predictions by labelled condition, wait, history and identity, plus relative errors per cell. Full probability vectors are included for the key example masks. The CSV files preserve denominators and evaluation conditions.
* [The NumPy implementation](frozen.py) steps the full grid for encoding and ongoing live sessions. For independent reads after fast reset it also derives an exact affine map. The name arrives to a zero key. Only “likes” can then write, along the queried direction. Tracking 16 linear coefficients and an eight-component offset through nine ticks evaluates every independent branch without serial replay. Full stepping on every clean query and every targeted mask-delay case validated this reduction to within 3.4 × 10⁻¹⁵.
