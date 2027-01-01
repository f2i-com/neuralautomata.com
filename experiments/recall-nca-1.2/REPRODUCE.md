# Reproducing Recall NCA 1.2

Open [Recall NCA 1.2.html](viewer/Recall%20NCA%201.2.html) directly for local inference with no installation. This directory also contains all 135 full checkpoints, four preliminary runs, numerical results and the scripts for training and independent verification. There is no dependency on an earlier project. The unmodified 1.1 cell implementation is in [corner.py](corner.py).

## Try a checkpoint

Run the commands from the 1.2 directory. The experiment used Python 3.11, PyTorch 2.11.0 with CUDA 12.8 and float32. The implementation also runs on CPU. Below, both orders of Will and Bill were absent from training.

~~~python
import torch
from binding import WORDS, COLOURS, load_model

net = load_model("runs/geometry/unique-f0-s1.pt")
for query in ["will", "bill"]:
    words = f"will likes red bill likes blue {query} likes".split()
    x = torch.tensor([[WORDS.index(word) for word in words]])
    with torch.no_grad():
        p = net(x).softmax(-1)[0].tolist()
    print(query, dict(zip(COLOURS,p)))
~~~

To try memory in isolation, load the corresponding file from `runs/geometry_memory`, import `reset_fast` from `train` and call `net(x, gap=6, interrupt=reset_fast)`. To break communication for an entire episode, pass `cut=True`. A new call always starts with empty state.

## Verify the supplied runs

~~~powershell
python -B -m unittest -v test_binding
python -B verify.py
python -B codes_audit.py
python -B stress.py
python -B export.py
python -B verify_engine.py
python -B viewer/pack.py
python -X utf8 -B viewer/test_viewer.py
~~~

* [verify.py](verify.py) independently enumerates the split, checks a fingerprint of each training set, reloads each full checkpoint on CPU and compares test counts, immediate and reset predictions and causal checks against the training records. It checks both far-cell fields at every tick before the query can reach them. Add `--write` to regenerate [verified.csv](verified.csv) and [verified.json](verified.json).
* [codes_audit.py](codes_audit.py) uses the four possible histories of an individual bit to evaluate all pairs of eight-bit IDs. It verifies a sample of direct eight-copy model calls for each checkpoint. Add `--write` to regenerate [code_distance.csv](code_distance.csv).
* [stress.py](stress.py) regenerates [stress.csv](stress.csv). It uses CUDA 0 when available. Three-fact episodes have eleven words and seven silent ticks. With no interruption or delay, all eleven words pass through exactly the same rule in sequence.
* [export.py](export.py) rebuilds the browser engine from [engine.template.js](engine.template.js) and 15 seed-1 checkpoints. [verify_engine.py](verify_engine.py) needs Node.js. It checks 2,880 final predictions and 180 complete traces, including cuts. All final decisions matched, with a maximum absolute difference below 0.000003. The final UI test uses Python Playwright and installed Chrome with networking disabled.

## Retrain in a fresh directory

Make a new experiment directory containing `corner.py`, `binding.py`, `train.py` and the evaluation scripts. The trainer refuses to overwrite an existing output folder. The four short runs are exploratory only. The full runs use seeds 1, 2 and 3 and all five folds by default.

~~~powershell
python -B train.py --out pilot --models shared,varied,baseline,dense --folds 0 --seeds 1 --updates 400
python -B train.py --out runs/main
python -B train.py --out runs/memory --models baseline,shared,varied --interrupt
python -B train.py --out runs/geometry --models unique --device cuda:1
python -B train.py --out runs/geometry_memory --models unique --interrupt
~~~

The original run used two RTX 5090 GPUs with overlapping jobs. On one GPU omit `--device cuda:1`. For CPU use `--device cpu`. For GPU without graph capture use `--eager`. Sampling uses a CPU generator seeded with 2000 plus the model seed. Each full trial draws 64 questions with replacement per step for 1,200 steps. AdamW uses learning rate 0.008, weight decay 0.001 and gradient clipping at norm 1. The sole loss is cross-entropy for the final colour. Five ordinary warm-up steps per schedule block count toward the total, followed by CUDA Graph replay. Only final weights are evaluated, with no checkpoint selection.

The immediate schedule has no gap. The retention schedule uses 600 updates at zero delay, then 200 each at 2, 4 and 6 silent ticks between the facts and question. In the last block, half of each minibatch loses its entire processing state and signals immediately before the query. The erase mask is shared by all eight copies of an example. The slow field remains intact.

All 139 jobs together processed 83,763,200 input tokens, counting each word once per example, excluding silent ticks and repeated computation across bit copies. Each full run processed 614,400. Summed training time was approximately 599 seconds, excluding evaluation. Peak PyTorch allocations were below 233 MiB per trial. Timings include contention and should not be used as controlled throughput comparisons. Each JSON file records its arguments, training time, allocation, parameter count, sampled losses and scores. The matching PT file is a tensor state dictionary without optimiser state. Different devices and library versions can change floating-point results.
