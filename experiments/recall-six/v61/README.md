# Recall 6.1 · Chat with a local writer

[Open the demo](https://neuralautomata.com/softn/#recall-six-one) · [Standalone SoftN app](https://neuralautomata.com/downloads/recall-six-one.softn) · [Findings](REPORT.md) · [Player checks](PLAYER.md)

Start with **hey**, tell Recall about your day, then ask a follow-up. To test approved memory, choose **Follow a friend**, review the two proposed facts, then approve a correction and start a new chat. Ask “Where does Mira’s friend live?” and choose **Compare all 4**.

D starts with both the graph and approved memory available. It can read approved cells for individual steps in a path. A uses recent text, B permits a direct read and C builds a graph from visible statements. The older [Recall 6](../README.md) remains available with its own workspace. Only the user can approve facts. New chat keeps approved facts, whereas Clear workspace removes them from this player. File imports and the preview have distinct storage identities.

Every social reply comes from the neural writer. The starters fill in editable user prompts. `chat.mjs` separates small talk from fact checking, so “G’day” and “I’ve had a rough day” do not trigger a calendar lookup. Ordinary chat shows a single response. When the checker supplies a different answer it labels the origin and keeps the raw draft in **Inspect**. Generated text is never approved automatically. The model has a short context, a limited set of fact types and no live internet access. Use fictional examples.

## Quick start

Use Node 22.12 or newer in the site repository. The repository includes the packed model and its [training metadata](writer.json).

```powershell
npm ci
npm run build
node tools/check-chat.mjs
npm run test:recall-six-one
npm start -- 4197
```

Use the printed port and `/softn/#recall-six-one`. The player uses one 49,750,400-parameter writer and the released ZIPP SIMD decoder. The downloadable engine-2 app contains its own weights, font, tokenizer and runtime assets. After loading it asks for no network permissions. A separate desktop SoftN distribution has not been tested.

## Training record

Training used the original project's local scratch-trained checkpoint. Repacking that checkpoint reproduced the original SHA-256 before adaptation. The same 4,096-token BPE, conversation markers, maximum 12 recent exchanges, 160-token prompt and 96-token response are used throughout. Token-level cross-entropy covers the response and end marker only. No third-party weights are used.

| Stage | Training | Checkpoint rule |
| --- | --- | --- |
| First pass | 151,984 examples, 1,797,404 reply tokens per epoch. Two epochs, batch 120, 2,534 updates. | Lowest loss on 3,000 generated development prompts. Epoch 2 won. |
| Refinement | 105,493 further examples, 1,423,063 reply tokens. One epoch, batch 112, 942 updates. | A single fixed epoch followed by local selection checks (`selection.md`). |

The first stage used 24,000 earlier practice replies from `recall5-runs/v6/language/practice.jsonl`, 101,984 generated factual and uncertainty examples and 26,000 social, introduction, acknowledgement, interest and action prompts. Development shares generator structure. Its token loss fell from 0.998 to 0.0254. This is a training diagnostic, with no claim of general language understanding.

The second pass randomly reordered evidence and added distracting facts, negative statements, topic shifts and follow-up questions. Its 17,000 rehearsal examples came from the project’s previously prepared local dialogue collection in `recall5-runs/v2/data/chat-train.npy`, restricted to short English dialogue-like turns in source bucket 1 and filtered for control strings, identifiers and certain topics. The source includes machine-authored material. No visitor messages were used.

Both stages fine-tuned the whole model with AdamW, betas 0.9 and 0.95, decay 0.04, 5.5% dropout, gradient norm cap 1, warmup and cosine learning-rate decay. Peak rates were 0.000065 and 0.000042. Training used PyTorch 2.11.0+cu128, NumPy 2.4.3, tokenizers 0.22.2 and Python 3.11.6 on a GeForce RTX 5090. BF16 was used on CUDA. The export keeps vector parameters in FP32 and quantises matrices per row to signed 8-bit weights with FP32 scales. [Training metadata](writer.json) identifies scripts, seeds and input hashes. CUDA reruns can differ slightly.

## Reproduce locally

The following commands assume the original author’s `../recall5-runs/` folder and training environment. The runnable app and test suite above need neither the private training files nor a GPU. Keep the archived output paths intact. Use a new folder for each experiment. The initial trainer resumes from its last complete epoch. The refinement is a single pass.

```powershell
npm run train:recall-six-one -- --device cuda:0 --out checks/61/first
npm run refine:recall-six-one -- --device cuda:0 --parent checks/61/first --out checks/61/refined
node experiments/recall-six/v61/eval/candidate.mjs --full --device cuda:1 --writer checks/61/refined --baseline ../recall61-work/eval/original --out checks/61/pilot
```

For an independent rerun with the installed writer and a newly generated baseline, use

```powershell
npm run eval:recall-six-one -- --smoke --device cpu --out checks/61/smoke/trained
npm run eval:recall-six-one -- --full --device cuda:1 --out checks/61/full/trained
python -B experiments/recall-six/v61/replay_selector.py --from-run ../recall6-work/selector/full --out checks/61/selectors --device cuda:0
node experiments/recall-six/v61/probe.mjs
```

The selector replay uses the older archived selectors’ fixed turn choices. Refer to the [matched comparison](eval/README.md), [100-turn challenge](challenge/README.md), [fresh pilot](challenge/fresh/README.md) and [player tests](PLAYER.md) for detailed commands. Replace device numbers to match available GPUs or use CPU in a separate run folder.

## Included files

The [6.2 update](../v62/README.md) starts from this release’s packed 6.1 writer. Both versions are available independently. The build verifies the weights against the matching metadata. The study notes reference local archives under `recall61-work`. Raw training data, exploratory checkpoints and review records stay outside the release.
