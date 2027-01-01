# Recall NCA 1.0

[Live experiment](https://neuralautomata.com/experiments/recall-nca-one/) · [SoftN player](https://neuralautomata.com/softn/#recall-nca-one) · [Offline HTML](Recall%20NCA%201.0.html) · [SoftN app](web/recall-nca-1.0.softn) · [Results and methods](STUDY.md) · [Reproduction guide](REPRODUCE.md)

This is a separate, local experiment in learning associations with recurrent two-dimensional neural cellular automata. It includes the supplied pilot, independently retrained weights, new PyTorch models, comparisons, measurements and a portable app. The neural grids use neither attention nor external fact retrieval. The transformer, GRU, Recall store, key-value map and graph are separate controls. There is no connection to a Recall chat session.

**The grids learned useful associations in a narrow setting. The evidence does not support an advantage from multiple rules or spatial communication.** On 240 held-out questions averaged over three seeds, one rule scored 92.4%, three rules 91.4%, the dual grid 91.7% and a GRU 93.2%. Turning off neighbour exchange throughout dual-grid training still yielded 92.2%. Forcing information to travel from corner to corner yielded only 60.1%, close to the 60% last-colour shortcut.

## Try the experiment

Open **Recall NCA 1.0.html** in a browser. It contains the weights, ZIPP kernels, measurements, fonts and a downloadable SoftN archive. It works offline. The separate [SoftN instructions](web/README.md) cover running the bundled player or rebuilding the archive.

![Two live grids showing processing and memory channels alongside probabilities and playback](web/preview.png)

1. Start with *Will likes red. Bill likes gold. Will likes*. Ask about Bill instead. Both questions use the same two facts.
2. Select the sixth token, **gold**. At that point the two facts have been read and the question has yet to arrive. Inspect a cell or switch to **Rule selection**.
3. Choose **Clear fast**, then **Step** twice. The slow grid is the only remaining source of earlier context. Repeat with **Interrupted** training, then try **Damage** and **Sleep** before the question.
4. Open **Benchmarks** for matched training results, memory interventions, generalisation probes and loss samples. The viewer uses seed 1. Results average all three new seeds. Intermediate probabilities are model outputs even before a complete question.

The viewer predicts four colours. The [word model](language.py) is a separate continuation of the same cellular architecture with a 66-token vocabulary and autoregressive decoding. It can generate replies, but the tiny synthetic lessons produced frequent errors, repetition and forgetting. It is not suitable for general conversation.

## Research files

| Question | Evidence |
| --- | --- |
| Did the original experiment reproduce? | [All ten seeds per model](pilot/README.md), [checkpoint audit](pilot/audit.json) |
| How do cells update and exchange state? | [Equations and experiments](STUDY.md), [PyTorch implementation](cells.py) |
| What was the training budget? | [Fact trials](benchmarks.csv), [per-seed logs and checkpoints](runs/), [training code](train.py) |
| What survives a memory lesion? | [Repeated erasure tests](runs/memory.json), [programmed controls](controls/README.md) |
| Did language learning transfer? | [Per-stage language measurements](language.csv), [data and decoder](language.py) |
| Does browser inference match PyTorch? | [Exporter](export.py), [browser checks](verify.mjs), [UI checks](web/test_lab.py) |

The complete run used short jobs on GPU 0. Independent seeds can be distributed across both devices with [shard.py](shard.py).
