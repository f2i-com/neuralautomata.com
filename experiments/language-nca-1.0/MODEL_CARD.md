# Language NCA 1.0 model card

**Intended use.** A research instrument for testing whether a causal decoder can turn short sentences into editable facts and questions. All examples use fictional people. Do not rely on this experiment for real personal records. It can assign a claim to the wrong person, keep an obsolete answer or silently accept an uncertain claim.

## What is trained

The [seven layouts](configs/sizes.json) share a tied 4,096-token embedding, rotary 32-channel attention heads, dense causal attention, pre-normalised RMSNorm blocks, a GELU feed-forward network, two 32-channel memory projections and a 16,512-parameter local update rule. The [tensor census](results/census.json) counts each unique tensor once. The 512-token maximum is per command. No previous command's attention cache is supplied to the next. All primary checkpoints start from random weights.

The portable checkpoint is **pilot-1M-swapped-11-base**. It has 1,000,608 parameters, including the grid, and uses 4,002,432 bytes of FP32 parameter data. The standalone HTML includes a base64 encoding of those floats, code, fonts and a byte-level BPE vocabulary. In Python, the same export loads through [portable.py](lnca/portable.py) without executing JavaScript. The tokenizer has 128 reserved IDs. Surface words in the supervised stages are split, lowercased and encoded separately. The registry replaces registered names with person IDs and known attribute values with reserved tokens. Neither arbitrary new attributes nor unregistered people are supported. The lab uses two fixed display slots. The world tests permute the slots independently of their meanings.

## Four training stages

| Stage | Pilot inputs | Main inputs | Objective |
|---|---:|---:|---|
| Prose | 2,097,152 | 64,000,000 | Next token on raw or transformed WikiText |
| Meaning | 2,200,000 | 16,000,000 | Predict a typed command or express a supplied event |
| Memory | 1,800,000 | 32,000,000 | Mix commands, replies and delayed neural reads |
| Dialogue | 1,600,000 | 16,000,000 | Grounded replies, greetings, clarification and grid rehearsal |

The nominal budgets count non-padding training positions, including repeated templates and command positions. Initial article chunks receive BOS, later chunks receive the previous token. Chunk tails and partial batches are retained. Prose training counts the first target after BOS. The raw corpus mask separately records next-token targets within the article. Supervised token counts, elapsed times and per-phase checkpoints are in the [job ledger](results/jobs.json). Grid data generation and auxiliary inference calls are extra computation. Repeated synthetic phrases do not represent unique naturally occurring English.

Training uses AdamW with betas 0.9 and 0.95, decay 0.1 on matrices, norm clipping at 1, and a 3% warm-up followed by cosine decay within each phase. The 1M pilot peaks at 0.001 and the other runs at 0.0003. Main global batches target 32,768 positions, pilots 4,096. Smaller microbatches accumulate gradients normalised by the number of labelled targets. The two GPUs run independent jobs. No distributed replicas or speed-up claims. FP32 parameters, BF16 mixed precision and FP32 grid updates are used on the workstation.

## What is learned and what is supplied

- The decoder predicts the operation, argument slots, ordered fields and stop token under a fixed grammar. The caller supplies speaker identity and local name bindings. There is no Recall English parser in this path. A constrained output can still be semantically wrong. The template for a checked reply is independent of the greedy draft.
- In language examples the prompt and supplied evidence are masked. The model is trained to express the evidence, including its literal value. The cell loss is on the expected value after observation. A read contains no answer token. One or two writes are followed by a separate read. Two thirds of update steps during the final stages allocate roughly half their input budget to grid episodes. After 65% of each of those phases, every seventh eligible step by global step index uses predictions for the first write and read. Later edits are still supplied. This limited schedule is recorded in [grid.py](lnca/grid.py).
- The exact executor and fallback policy are runtime components. They receive the same predicted writes and plans as the grid. The combined score retries the full plan against the dictionary only if the grid ends in Unknown. A spurious Conflict prevents recovery. Training uses supervised evidence prompts and differentiable episodes. It does not optimise an end-to-end learned fallback policy.
- Each grid update takes the previous cell and four cardinal neighbours with zero boundaries plus an input at the top left on tick one. A shared 192 → 64 → 64 network computes a gated update on 16 cells with 32 floats each. Only the bottom-right state projects into the observation token. One command takes seven synchronous updates or 112 cell updates. The live grid uses 2,048 bytes. Frame playback, the name map, the dictionary and source ledger consume extra storage. Queries use an isolated grid copy.
- The browser reconstructs each intervention from its selected reports. This tests evidence substitution and omission. The console also accepts sequential corrections. Logical deletion in a source ledger retains history. No secure deletion is promised.

## Limitations

The training generator covers six fields, twelve person slots and four source IDs. It has a small number of surface families. It never supervises a four-to-six-field plan. Independent tests cover those lengths, unfamiliar corrections and messengers. A missing final answer can accidentally be scored right because a much earlier step failed. Check complete traces. The experiments cannot establish general conversational competence or separation of all factual knowledge from learned weights. The prior Recall writer and hybrid controls use different information and training histories.

Only the 1M and 10M sizes were trained here, with one seed. The remaining sizes have verified tensor counts only. The full-article passes, causal objective controls, a separate no-grid run, wider grid capacities, distributed profiling, trained ternary variants and human review remain unmeasured. The small post-training compression probe is separate. There is no learned open-domain technical assistant, general loan or ownership interpreter, or learned queue for pending symmetric comparisons. Additional controls are described in [STORE.md](STORE.md), [TECHNICAL.md](TECHNICAL.md) and [DATA.md](DATA.md).
