# Recall 6.6 · Training a small ternary writer to use evidence

[Try the local app](http://127.0.0.1:4206/softn/#recall-six-six) · [Player tests](PLAYER.md) · [All benchmark results](BENCHMARK.md) · [Decoder measurements](KERNEL.md) · [Reproduce](REPRODUCE.md)

**Can a small language model use changing facts more reliably while fitting inside a portable SoftN app?** In the main comparison, the 249,073,920-parameter writer answered both versions of **482 of 500** factual pairs correctly before checking. Recall 6.5 Ternary passed 447. A fixed-scale writer given the same extra training passed 449. The new writer remains inconsistent in casual conversation.

Try **Follow a friend**. Tell Recall about a friendship, give the friend a different home city, then ask where the friend lives. Read the retrieved statements, the original draft and the final answer. Change just the city and run it again. For a persistence test use **Review facts**, approve a fact and start a new chat. Only approved facts can cross that boundary. Memory writes change local cells. They do not train the model.

## The three experiments

1. **A larger language curriculum.** Both training arms saw the same 273,859 examples once, totalling 22,904,218 tokens. Text outside the supervised spans provides context. The loss covers 10,898,195 prediction targets. This is 3.78 times the total tokens and 10.29 times the supervised targets in one 6.5 pass.
2. **Learn the scale of each group of 128 weights.** Start with the project's own full-precision 6.5 large writer and calibrate its paired projections. Train with increasingly strong quantization and finish with hard ternary projections. Compare against fixed scales and hard quantization throughout. No external pretrained model was loaded.
3. **Read packed weights directly.** ZIPP constructs tables of signed sums of the input activations. A packed base-three byte indexes the sum for five weights. This removes the need for an expanded copy of every matrix. In paired local tests on the final weights, median time per forced token fell from 61.85 to 24.06 ms, and WebAssembly linear memory fell from 172,752,896 to 100,335,616 bytes. This excludes the rest of the browser. All 256 CPU-reference greedy decisions matched.

### What the training data contains

| Source | Training rows | Purpose |
|---|---:|---|
| Six labelled chat files in `diffusion-chat/data` | 46,743 | Short replies and conversational context |
| Local conversation shard | 47,257 | More distinct requests and replies |
| Cosmopedia passages | 31,863 | Explanatory prose |
| FineWeb-Edu passages | 31,996 | General text continuation |
| Earlier reasoning tasks | 54,000 | Retain the original writer's skills |
| Additional generated pairs | 62,000 | Names, corrections, stories, instructions, accented names and contrasting turns |

The [corpus builder](corpus.py) decodes the local shard vocabulary and re-encodes text with Recall's tokenizer. It checks role markers, excludes truncated chat replies, screens content and length, and deduplicates final chat requests. Earlier chat inputs, known evaluation prompts and designated test terms are excluded. Each prose example starts at a sentence boundary, uses eight prefix tokens, and comes from a separate document in its shard. The next tokens are trained as prose. There are no invented chat roles in these passages.

The sources include synthetic assistant replies and derivatives of public corpora. Filters cannot guarantee provenance, privacy, or suitability. No personal browser sessions were collected. The raw corpora and tokenized rows stay out of the app and delivery archives. Rights for public redistribution require separate review. This is a local experimental build.

### How training works

For each block of weights `w`, start with calibrated scale `s0` and learn a multiplier `exp(a)`, with `a` clamped between −0.35 and 0.35. Set `s = s0 exp(a)` and `q = clamp(round(w / s), −1, 1)`. The [trainer](train66.py) interpolates from the latent weights to `s q` using a smooth cubic ramp from 2.5% to 60% of the updates. The final 40% use only the hard grid in the projections. Latent weights receive a straight-through gradient. Each scale receives a block-aggregated surrogate gradient divided by the square root of 128. The scales changed by an average absolute 6.48% relative to their initial values.

The control fixes the initial scales. Both arms use the same underlying network, calibration, training rows, batch order, learning-rate schedule and final-update rule. The primary run used 2,590 AdamW updates with batches up to 112 shorter or 80 longer examples. Nominal rates were 0.000016 for the writer and 0.0014 for scale multipliers. Training used BF16 autocast with FP32 master parameters. On the original reasoning examples, the objective combines 15% target loss and 85% teacher divergence at temperature 2. Other examples use target loss only.

The 1,904,640 trainable scale offsets fold into the existing export scales. A block stores 128 ternary digits in 26 bytes and its scale in four bytes. The shared embedding table uses signed eight-bit values, the norms use FP32, and activations remain floating point. **1.58 bits** describes the information in an ideal ternary digit. Actual writer storage is 62,546,944 bytes, or about **2.01 bits per model parameter**. The complete compressed SoftN app is 56,683,852 bytes and includes the separate 15,171-parameter reader, runtime, fonts and UI.

## Language prediction

Perplexity measures how surprising the reference continuation was to the model. Lower is better within a row. Each model received the same tokens. These scores cannot establish conversational usefulness.

| Evaluation | Rows | 6.5 Compact | 6.5 Q4 | 6.5 Ternary | Fixed scales | Learned scales + ramp |
|---|---:|---:|---:|---:|---:|---:|
| Original held chat | 102 | 31.36 | 29.85 | 30.99 | 27.03 | **23.32** |
| Earlier reserved chats | 384 | 5.44 | 5.51 | 5.74 | 5.49 | **4.95** |
| Additional chat | 512 | 6.49 | 6.56 | 6.88 | 6.20 | **5.56** |
| Cosmopedia | 512 | 48.47 | 48.15 | 53.70 | 31.09 | **25.19** |
| FineWeb-Edu | 512 | 58.34 | 58.33 | 65.17 | 40.20 | **34.46** |

The original held chat test retained the same 102 prompts and 4,148 reply tokens as 6.5. One further item failed encoding or length limits. Against the fixed-scale control, the relative change was −13.73% with a 95% paired bootstrap interval of −14.87% to −12.60%. We resampled whole examples 10,000 times with seed 6603 and recomputed the token-weighted score. These intervals measure variation across examples only.

[An additional audit](language-audit.py) checked for normalized prompt matches, exact targets and shared runs of 13 target tokens anywhere in this round's training examples. All 102 original cases remained. Boilerplate recurred in the additional chats. After dropping every flagged case, 344 of 512 remained, with perplexity 7.68 for 6.5 Ternary, 6.90 for fixed scales and 6.19 for learned scales plus the ramp. The direction held across all five subsets. Eight normalized prompt overlaps between training and development occurred in synthetic intent examples outside these language scores. Similar templates and exposure during earlier pretraining remain possible.

## Reasoning, corrections and limitations

The primary test holds the question fixed and changes a relevant fact. A pair passes only if the uncorrected writer succeeds both times. The 6.6 advantage over the matched fixed-scale control was 6.6 percentage points, with a paired 95% interval of +4.4 to +9.0 points. All five systems reached 500/500 after the evidence checker. This reflects the combined system. The experiment cannot distinguish the contributions of the learning schedule and the scales.

Open `Recall-6.6.html` in the delivery folder to explore all 500 pairs offline. Select a comparison model and choose a filter. Against 6.5 Ternary there were 36 gains and one regression. The viewer includes the evidence given to each writer, which sometimes supplies the answer directly.

The full study kept the 6.5 reader fixed across 34,760 outputs. The version in the app adds a small [display safeguard](chat.mjs) after browser testing revealed premature goodbyes. If an acknowledgement of parsed facts comes back as a sign-off, the player labels the repair, shows the original draft and thanks the speaker. It never saves a fact. In a separate rerun of the 220-turn conversation test, context sign-offs fell from 21 of 90 to zero. All 2,512 fixed app cases stayed unchanged. This correction is separate from the writer result.

Weaknesses remain. The new writer scored 15/40 on live social turns, 24/32 on the new farewell pairs compared with 32/32 for the previous ternary writer, and 43/48 on unfamiliar live queries compared with 48/48 previously. Twelve of 64 new path questions exceeded the writer's evidence budget. The checker recovered all twelve. The primary factual score should not be interpreted as general reasoning accuracy. Human assessment of the 2,160 blinded items is pending.

## Does it repeat?

We repeated training for **both** arms with the same examples, initialization and optimizer settings, changing the shuffle seed. The first writer remained locked in the app. Variable-length batching gave the second seed four additional updates over the same number of tokens. A fresh decode of the first two writers reproduced all 2,000 draft token sequences for the original Combined test.

| Training seed | Updates | Fixed pairs | Learned + ramp pairs | Paired difference and 95% interval | Held chat perplexity, fixed → learned |
|---|---:|---:|---:|---|---:|
| 660713, installed | 2,590 | 449/500 | 482/500 | +6.6 points [4.4, 9.0] | 27.03 → 23.32 |
| 660714, repeat | 2,594 | 448/500 | 475/500 | +5.4 points [3.4, 7.6] | 27.05 → 23.42 |

The second comparison gained 29 pairs and lost two. The learned writer also had lower perplexity in the other four language subsets. The repeat covers the primary Combined test and language scores only. The intervals describe variation across test pairs within each seed. Two shuffles of one corpus and one initialization provide limited evidence about other datasets and training runs.

## What to test next

* Teach the writer to distinguish an acknowledgement, an invitation to continue and a real goodbye. Include ordinary factual statements and assess fresh conversations blind.
* Compress long paths into shorter evidence with exact source references, then measure the twelve budget failures separately and repeat on unseen graphs.
* Separate ramp-only and scale-only training while keeping data and compute comparable. This would show how much each contributes to the joint result.
