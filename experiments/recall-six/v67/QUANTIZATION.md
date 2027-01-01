# Which part of ternary training helped?

The strongest result in this four-run comparison came from learning the scales. Keeping the grid fully ternary from the first update worked well. **For the next large training run, use learned scales and include a hard-grid baseline.** More seeds and a different starting checkpoint would be useful before dropping gradual quantization more generally.

## Design

All four writers started with the same 249,073,920-parameter 6.5 full-precision parent, matching calibration, stored data, batch order, seed 660713 and 2,590 updates. All used BF16 autocast and FP32 parameters. The projection weights have three levels with a scale per 128 weights. The news, interruptions and additional dialogues introduced in 6.7 are excluded from this comparison.

The original 6.6 study ran the fixed and combined corners. The [additional trainer](factor.py) imports the same grid, optimizer inputs, batching, packing and loss primitives and verifies the original source hashes and data manifest. It adds the two missing conditions. Scale learning uses the same log multiplier, cap and gradient as the combined case. The gradual schedule interpolates from latent to hard weights over updates 2.5% through 60%. Activations remain floating point.

[Paired inference](factorial.mjs) sends the exact same 1,000 Combined inputs to every packed writer. The reported draft score requires both sides of a pair to pass. We repeated the original two conditions during scoring and compared every draft token sequence against the archive. All 2,000 matched. No reader corrections count toward these scores.

| Scales | Grid | Draft pairs | Chat perplexity, 102 | Other chat, 512 | Cosmopedia | FineWeb-Edu |
|---|---|---:|---:|---:|---:|---:|
| Fixed | Hard throughout | 449/500 | 27.03 | 6.20 | 31.09 | 40.20 |
| Fixed | Gradual | 444/500 | 28.40 | 6.53 | 37.19 | 46.56 |
| Learned | Hard throughout | **484/500** | **22.78** | **5.48** | **24.06** | **33.36** |
| Learned | Gradual | 482/500 | 23.32 | 5.56 | 25.19 | 34.46 |

Lower perplexity indicates the writer assigned higher probability to the supplied reference continuation. It does not tell us how a human rater would assess an unscripted conversation.

## What the differences mean

| Intervention | Difference in percentage points | Paired 95% interval |
|---|---:|---:|
| Learn scales, hard grid | +7.0 | +4.8 to +9.4 |
| Learn scales, gradual grid | +7.6 | +5.4 to +10.0 |
| Introduce the grid gradually, fixed scales | −1.0 | −2.0 to −0.2 |
| Introduce the grid gradually, learned scales | −0.4 | −1.0 to 0.0 |
| Average effect of learning scales | +7.3 | +5.2 to +9.6 |
| Average effect of gradual quantization | −0.7 | −1.3 to −0.2 |
| Interaction | +0.6 | −0.4 to +1.6 |

For the averages and interaction we take per-world differences, then sample the 500 worlds with replacement 10,000 times with seed 67031. The main effects average the two conditional differences equally. The interaction is the change in the estimated scale benefit when using the ramp. The conditional effects use the original 6.6 paired procedure. The intervals describe variation across synthetic worlds. All four conditions use one seed, two were run earlier, and this model was initialized by expanding an existing network. The two-pair difference between the learned runs is small. There is no strong evidence here that the two changes interact.

The **6.7 demo** continues from the verified packed 6.6 model on a separate curriculum. It uses a hard grid and trainable scales for all 766 additional updates. We kept that starting point fixed when planning the comparison. The 484-pair run above is an experimental control.
