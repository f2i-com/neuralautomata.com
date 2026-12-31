# Recall 6.2 · Keeping people straight

[Open Recall 6.2](https://neuralautomata.com/softn/#recall-six-two) · [Download the SoftN app](https://neuralautomata.com/downloads/recall-six-two.softn) · [Read the measurements](eval/README.md) · [Player checks](PLAYER.md)

Send **“I live in Perth. Nora lives in Cairns.”** Then ask **“Where does Nora live?”** and **“What about me?”** The second question leaves out both the topic and the previous answer. Recall has to keep the city question, change the person and find the right statement.

To keep a detail between chats, enter it and choose **Review facts**. Check the suggested records before selecting **Approve selected**. Start a new chat to test recall without the earlier conversation. Use fictional details. Anyone with access to this browser profile or a saved snapshot might read them. [Try a correction or an ambiguous question](CONTINUITY.md).

## What changed

- The reader recognises a limited set of ways to introduce yourself and ask about a different person. It can ask you to choose between two names when a pronoun is ambiguous.
- Approved facts about the speaker have a separate key. Giving the same name to a character does not merge their records. A changed detail replaces one approved value. Other people and fields stay intact.
- The writer was adapted for related follow-ups, switching subjects and using personal details. The model, tokenizer, ZIPP decoder and memory code ship together. Inference runs locally. Approvals update the memory cells while the model weights stay fixed.
- **Inspect** separates the writer’s draft, the supplied evidence and the final answer. The checker can replace a wrong draft with an answer supported by the evidence. A clarification may come from the reader. Small talk has no such factual guarantee.

## Did it help?

| Test | 6.1 | 6.2 |
| --- | ---: | ---: |
| Writer alone, three people described in one prompt | 12/30 | 25/30 |
| Same pilot, all three people answered correctly | 0/10 | 7/10 |
| App, writer draft on personal details after a new chat | 0/8 | 8/8 |
| App, writer draft on the separate three-person challenge | 36/36 | 33/36 |
| App, final displayed answer on unambiguous factual questions | 52/76 | 76/76 |
| Earlier paired test, raw writer in combined mode | 484/500 | 477/500 |
| Earlier multi-step subset, raw writer in combined mode | 72/75 | 72/75 |

The small app challenge uses a different question format and includes the reader and the checker. Its 76 correct displayed answers include repaired drafts. For example, on one test the writer changed a rat to a rabbit. The checker restored the animal in the evidence. The older paired test also shows why keeping [6.1](../v61/README.md) available matters. The estimated change in that test was −1.4 percentage points, with a paired 95% interval from −3.2 to +0.4.

Topic switches improved on one set of ten prompts. Other follow-ups repeated the same question form, sometimes without adding anything new. These are exploratory tests on scripted English and include previously seen evaluation tasks. They cannot establish general conversation quality. A useful next study would freeze a new set of multi-person conversations with unseen phrasings, then have people rate relevance and repetition without seeing the release labels.

## Training and selection

The starting point is the project’s [packed 6.1 writer](../v61/writer.json), derived from the scratch-trained Recall Chat model. This stage needs no private conversations. The [generator](dialogues.py) produced 170,516 training examples with 1,902,860 supervised reply tokens per epoch and 3,361 development examples. The 49,750,400-parameter writer kept its original tokenizer, 160-token input budget and 96-token response limit.

[Training](adapt.py) used AdamW, peak learning rate 0.000049, batch size 112, seed 622734 and two epochs with CUDA BF16. Development loss per reply token fell from 0.5089 to 0.1234 after 1,523 updates, then rose to 0.1498 at 3,046 updates. Epoch one supplied the adapted weights.

The first export lost ground on earlier tasks, so we tried [interpolating](blend.py) the adapted weights with 6.1. The selection score gives equal weight to the earlier and new development tasks. Within each group it averages the exact greedy reply rates across categories. Each candidate was quantised before scoring. The selection used development prompts, but the decision to try interpolation followed a benchmark run. Treat the repeated evaluation as exploratory.

| Fraction of weight update | Earlier tasks | New tasks | Mean |
| ---: | ---: | ---: | ---: |
| 30% | 97.01% | 73.78% | 85.40% |
| 45% | 96.22% | 74.85% | 85.54% |
| **60%** | **94.73%** | **81.58%** | **88.15%** |
| 75% | 91.60% | 80.02% | 85.81% |
| 100% | 84.04% | 67.21% | 75.62% |

The selected package contains a single writer. [Training metadata](writer.json) includes the source digests, label counts, loss curve and selection results. Its top-level SHA-256 identifies the released weights. The earlier checkpoint is recorded under `interpolation.parent`.

## Reproduce

Use Node 22.12 or newer from the website repository root. The checked-in models are enough to build and run the demo.

```powershell
npm ci
npm run build
npm run test:recall-six-two
npm start -- 4198
```

Open [the local player](http://127.0.0.1:4198/softn/#recall-six-two). For evaluation and training use Python 3.11, PyTorch 2.11.0, NumPy 2.4.3 and tokenizers 0.22.2. Use a fresh output directory for each study. Change the device to `cpu` if needed. CUDA runs can differ slightly.

```powershell
npm run eval:recall-six-two -- --smoke --device cpu --out checks/62/smoke
npm run eval:recall-six-two -- --full --device cuda:0 --out checks/62/full
npm run train:recall-six-two -- --device cuda:0 --out checks/62/train
python -B experiments/recall-six/v62/blend.py --device cuda:0 --input checks/62/train --out checks/62/selected
```

The training commands write a separate candidate. To test a new candidate, use a separate checkout and copy its matching `recall.bin` and `writer.json` into `experiments/recall-six/v62/` before rebuilding. See the [evaluation protocol](eval/README.md) for the direct pilot, input overlap and replay checks.
