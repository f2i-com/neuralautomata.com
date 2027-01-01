# Reproduce Recall NCA 1.8

[Open the lab](viewer/Recall%20NCA%201.8.html) in a browser for interactive use without any installation or network access. For research checks, extract the archive and run commands from its project directory. The tests ran under Windows with Python 3.11.6, NumPy 2.4.3 and Node 24.19.0.

## Check the package

~~~sh
python -X utf8 -B verify.py
~~~

This checks the frozen files, two independent challenge-set digests, generated browser engine and standalone page, 13 unit tests, 598 Python/JavaScript prompts and the SHA256SUMS manifest when present. The prompt tests compare 4,174 clause decisions, including 2,065 with learned name scores. There was one shared question rejection. See [parity measurements](results/parity.json). Earlier questions in a browser transcript set context, while scored Python questions run seven live ticks. The check compares final answers and scores after routing. It does not require equal elapsed ticks in those two workflows.

## Replay the scored runs

Use a working copy because these commands regenerate files under [results](results/).

~~~sh
python -X utf8 -B evaluate.py
python -X utf8 -B compare.py
python -X utf8 -B stress.py
~~~

- [evaluate.py](evaluate.py) replays the two challenge sets and four earlier script collections. For 1.7 and 1.8 it pairs checkpoints 1 through 5. Seed 0 is reserved for development. Each script begins with an empty session. Use the panel, model, seed, script and question or turn numbers to align CSV rows. Unknown, Conflict and refusal outcomes are all logged. The evaluation scores answers exactly, including names and accents.
- The first new set lives in [sealed](sealed/). It was scored once with the first prototype and then used for development. The independent final set lives in [validation](validation/). Its dialogue and event ledger hashes were recorded before running the frozen revision on it. The event ledgers are used only for scoring and the explicit oracle control. Both sets were authored by separate agents that had no access to the project, the other benchmark or previous results.
- The nearest-name control uses the same lexical and discourse rules as 1.8. At the neural assignment step it selects the nearest preceding name, falling back to the first, and the next name for the target. It has no learned skip or direction mechanism. The oracle supplies labelled updates, retains the same grid, and still parses each question. Both controls use the same answer inventory as 1.8.
- The paired intervals use 10,000 bootstrap samples of whole scripts with replacement and seed 18027. Each sample keeps all five runs and all questions from each selected script. See [scores.json](results/scores.json). The earlier 60-question panels and the 96-question multi-fact panels have different denominators.
- [compare.py](compare.py) rebuilds the first prototype in a temporary directory with the shared frozen baseline. It checks the prototype manifest and scores that version on the last question set. [stress.py](stress.py) exercises two name lists, three relation rotations, both directions, five lengths and five checkpoints. It compares the full state with the expected board and tracks incorrect writes as well as question outcomes. The [original](first/stress.md) and [revised](stress.md) stress reports are both included.

The first prototype snapshot lives in [first](first/). It shares the [frozen 1.7 components](baseline/) with 1.8, with relative imports for local Python packaging. The original studies are available in [the published 1.7 repository](https://github.com/f2i-com/neuralautomata.com/tree/61773576da80098ac8483bf9013023e31f9c7bfb/experiments/recall-nca-1.7). [scored.json](scored.json) preserves the state of the second run before a JavaScript word-boundary fix for accented names. Only the exporter input and generated JS differ in [freeze.json](freeze.json). The fix aligned the displayed clause metadata for Léon, Işıl and Iñaki. It did not change the scored Python model or the browsers’ top answers on the parity fixtures.

## Training and numerical checks

Training is optional. This study used PyTorch 2.11.0 with CUDA and one RTX 5090. Inference uses NumPy or JavaScript. To compare the exported parameters against PyTorch, run the following in an environment with PyTorch installed.

~~~sh
python -X utf8 -B -c "from verify import torch_check; torch_check()"
~~~

This replays the training-grammar check split for each scored checkpoint and compares 1,775 randomly generated labelled pointer decisions on its first 100 sequences. The maximum probability discrepancy was below 0.000001. The development split samples the same grammar as training. Its accuracy is a check on implementation and fitting, not a test of unfamiliar conversations.

To refit on a separate copy and export the resulting model, run

~~~sh
python -X utf8 -B train.py
python -X utf8 -B export.py
python -X utf8 -B viewer/pack.py
~~~

The trainer uses CUDA when available. Pass `--device cpu` for CPU training. [grammar.py](grammar.py) generates 20,000 training sequences with seed 18010 and 2,048 development sequences with seed 18011. The type vocabulary includes padding and role markers. Each sentence is padded to 40 typed tokens. Each prediction chooses a name occurrence or a skip slot. The training run uses 24-dimensional embeddings, a bidirectional GRU with 40 units per direction and two 32-dimensional query/key heads. Distance indices are clipped to ±16. The final model adds a learned vector for each head and distance and initializes its scalar distance bias to −0.4 times the absolute distance. Training uses 520 AdamW steps, batch size 192, cosine decay from 0.006 to 0.0006 and gradient clipping at one. All learned weights are exported at seven decimal places.

GPU kernels, versions and saved line endings can affect exact hashes. The bundled weights define the reported runs. Re-fitting creates a new experiment and may fail the frozen file checks. Use a clean archive copy for exact verification.

## Browser testing and packaging

[Viewer instructions](viewer/README.md) include the three Playwright browser commands. The test environment used Playwright 1.62.0, Chrome and compatible Firefox 1589 and WebKit 2359 builds supplied with `--executable`. All four viewport sizes ran on each browser. The standalone HTML includes model weights, the two engines, CSS, fonts and licences.

~~~sh
python -X utf8 -B bundle.py
~~~

The packager checks the generated engine, HTML, internal document links and checkpoint inventory, writes a ZIP with a SHA256SUMS file, and compares the extracted bytes of each entry against the original.
