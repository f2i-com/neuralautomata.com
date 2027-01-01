# Recall 6.5 · Do five times as many parameters help?

[Try Compact](http://127.0.0.1:4205/softn/#recall-six-five) · [Try 249M Q4](http://127.0.0.1:4205/softn/#recall-six-five-large) · [Try 249M Ternary](http://127.0.0.1:4205/softn/#recall-six-five-ternary)

**Use Compact for everyday testing.** It has the smallest download, the most accurate reasoning drafts of the three packaged models, and the quickest replies in this run. Try Q4 for a stronger story writer. Ternary fits almost a quarter of a billion parameters inside the normal SoftN download budget. It has some conspicuous conversational failures. All three are local experiments. Recall 6.3 stays available as the public default.

[Player and examples](PLAYER.md) · [Reader changes](READER.md) · [Quantized decoder](KERNEL.md) · [Full benchmarks](eval/README.md) · [Reproduction and rollback](REPRODUCE.md)

## Try it in a minute

In D Combined, select the names example and send the messages one at a time. Noël lives in Hobart, Zoë in Darwin. Ask about Noël, then “And Zoë?” Inspect should highlight the right sentence for each person. Next, start a new chat and switch from listening to asking for one gardening idea. Read the unedited draft before the checked answer. Finally, try the corrected address of Mira’s friend. The original statement remains in the history while the correction changes the answer.

Each app loads one writer, the 15,171-parameter semantic reader and its ZIPP WebAssembly SIMD decoder. The four modes still separate the bare writer, one approved direct fact, current-chat graph and combined evidence. Memory only persists after review and explicit approval. The editions have separate workspaces. Use fictional information. Downloaded snapshots are independent of the in-app Forget control.

## What the trials showed

A correct pair requires both sides to pass. “Draft” means the generation before any evidence or instruction repair. Each writer in the scale comparison received the same 6.5 input token IDs. The main historical comparison retained the original prompts and grading.

| Writer | Reasoning drafts / 500 | Story drafts / 100 | Intent drafts / 100 | Intent shown / 100 | SoftN file |
|---|---:|---:|---:|---:|---:|
| Compact, 49.75M int8 | 460 | 71 | 58 | 92 | 46.23 MB |
| 249M float32 | 461 | 76 | 59 | 92 | Research checkpoint |
| 249M Q4 | 456 | 76 | 57 | 92 | 93.32 MB |
| 249M ternary after one pass | 441 | 79 | 33 | 91 | Control |
| 249M ternary after two ordinary passes | 447 | 84 | 48 | 74 | Control |
| 249M with a ternary-aware second pass | 447 | 71 | 34 | 76 | 56.54 MB |

Every row reached 500/500 on the checked reasoning control. Looking only at checked answers would hide the difference between the writers. The base 6.3 and 6.4 writers scored 455 and 417 raw. Compact gained 44 pairs and lost one against 6.4. The resulting +8.6 percentage points have a 95% paired interval of +6.2 to +11.2. Against 6.3 the improvement was one point [0.0, 2.2]. The earlier 6.2 target of 477 still stands.

**Distillation.** Compact uses a frozen 6.3 teacher distribution on earlier reasoning. Its matched training control without distillation scored 456/500. The estimated difference is +0.8 points [−0.2, 2.0]. We cannot assign all the recovery to distillation. Both runs started from the same 6.3 weights, used more targeted dialogue and changed the learning rate and schedule compared with 6.4.

**Understanding.** The reader preserves literal evidence, resolves an accent-insensitive spelling only when unique and can ask which person the user means. Checked names rose from 88 to 100 of the 100 previous name pairs. In the new 32 paired ambiguity cases the checked system scored 32/32. Raw Compact answered both sides of only 1/32. The checker contributes most of that result. A separate parser replay found that omitting the question mark from “Which city is home to me” could offer “Which City” for review. A guard blocks that interpretation. All 34,284 primary benchmark records were replayed after the fix and agreed apart from timing. No weights were changed. Direct exact profile frames improved from 313/1,200 to 386/1,200. The reader abstained on 796. This is still narrow coverage.

**Conversation.** Compared with 6.4, Compact improved from 40 to 58 raw and 65 to 92 displayed pairs on the previous automatic intent task. It needed 45 instruction repairs on 200 turns. Topical displayed advice improved from 3 to 18 of 20. The 60 listening replies still use only three distinct responses. In spontaneous social chats the topical, nonrepeated proxy slipped from 13 to 12 of 40. On 48 changed wordings all Compact drafts matched but 12 lacked verification. Delayed facts held at 18/18. Human ratings remain pending. Model-size and topic results should be interpreted separately from open-ended conversation quality.

## Can ternary improve accuracy?

A single balanced ternary value carries at most log₂(3), about 1.585 bits. Each block stores 128 projections in 26 bytes, five base-three digits to a byte with two unused digits at the end. Each block also needs a float32 scale. Token embeddings stay int8, normalization and inference activations use floating point. The complete 62,546,944-byte payload averages **2.01 bits per parameter**, including that overhead. It replaces a 996,295,680-byte FP32 checkpoint. The archive is 39.4% smaller than Q4. It uses 172,752,896 bytes of WASM memory because startup unpacks the trits into an efficient nibble representation. Smaller downloads did not produce proportional runtime memory savings.

A first comparison suggested a six-pair recovery from ternary-aware training. Equalising the extra pass removed it. The two-pass runs exchanged three wins each, a net change of 0 points [−1, 1]. In the same comparison ternary-aware training lost 14 points on raw intent and 13 points on raw stories. It mistook 16 of 20 closing turns for listening. It helped on some wordings and gained one of 32 new social pairs in the draft. We found a strong storage advantage and no reliable reasoning advantage from this recipe.

The ternary idea draws on [Ma et al., The Era of 1-bit LLMs](https://arxiv.org/abs/2402.17764). Recall uses a custom expansion and quantization procedure, including paired projections and floating-point activations. This experiment did not use external pretrained weights or reproduce the training scale of [BitNet b1.58 2B4T](https://arxiv.org/abs/2504.12285).

## Conversation data

The new local curriculum contains 88,192 examples and 6,063,019 total input and target tokens, including 1,059,436 supervised reply tokens per pass. Of those examples 8,192 came from filtered training records in `diffusion-chat/data`. These include public dataset derivatives and locally generated synthetic assistant replies. Only labelled chat training rows from the six named files in `data65.py` were eligible. We dropped tool scaffolding, removed duplicate final questions, screened content and length, excluded evaluation prompts and retokenized with Recall’s tokenizer. We did not train on the binary shards, held-out files, personal sessions or evaluation transcripts. The source hashes and counts are in the writer manifest. This is a local research use. Dataset redistribution and public release rights have not been established.

The following is a separate next-token diagnostic on reference replies. Lower perplexity means the model assigned higher probability to the written reply. It cannot establish how useful a generated answer is. All writers share the tokenizer and scored the same tokens. We scored 384 reserved local chat replies (13,136 tokens) and 102 of 103 examples from `conv_eval.jsonl` (4,148 tokens). One example was excluded by the input, target or overlap checks. These examples are held out from this adaptation. Exposure during the original writer's pretraining is unknown.

| Writer | Local development | Conversation evaluation |
|---|---:|---:|
| 6.3 | 8.48 | 68.54 |
| 6.4 | 10.59 | 93.98 |
| Compact | 5.44 | 31.36 |
| 249M float32 | 5.33 | 29.31 |
| 249M Q4 | 5.51 | 29.85 |
| 249M ternary after one pass | 6.03 | 31.23 |
| 249M ternary after two ordinary passes | 5.50 | 26.82 |
| 249M ternary-aware | 5.74 | 30.99 |

**Next research step.** Compare a larger, independently filtered chat curriculum with the present subset. Include contrasting farewell and listen-only turns, evaluate genuine free conversation blind, and repeat training with several seeds. For the ternary model, test learned scales and gradual quantization against the equal-exposure control. These findings come from a short adaptation of an expanded 6.3 writer with one training seed. They cannot settle the value of training a much larger model from random initialization.
