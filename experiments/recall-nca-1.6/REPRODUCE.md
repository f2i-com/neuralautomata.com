# Running Recall NCA 1.6

Open [Recall NCA 1.6.html](viewer/Recall%20NCA%201.6.html) locally for the interactive comparison and the transplant lab. For the command line, start in the extracted `recall-nca-1.6` folder. The scripts use Python 3.11 and NumPy. The training and checkpoint audit additionally use PyTorch. The browser comparisons use Node.js. Versions tested include NumPy 2.4.3 and PyTorch 2.11.0+cu128. All supplied inference paths work without a GPU or a network.

## Get a live answer

~~~python
from dialogue import Session

s = Session()
for turn in ['Noor: Zoë lives in Perth.',
             'Jin: Luca likes green.',
             'Noor: Actually, make that Hobart.']:
    parsed = s.tell(turn)
    print(parsed['person'], parsed['relation'], parsed['value'],
          parsed['reason'], parsed['error'])

print(s.ask('Where does Zoë live?')[0])   # Hobart
s.save('pending.npz')
loaded = Session.load('pending.npz')
print(loaded.ask('What colour does Luca like?')[0])   # green
~~~

A session retains the recurrent tensors, short routing queue, identity and source registries and conversational cues. Questions update the topic and keep the grid reached at the end of the read. The scores from `ask` are ordered as `s.labels`. A declined question raises ValueError. Inspect `error` on statements before relying on an update. Session files contain names and other remembered data. Use trusted local files.

## Replay from the included checkpoints

~~~sh
python -B run.py smoke
python -B run.py verify
python -B run.py full
~~~

The smoke command runs nine unit tests. Verification includes the text-model audit, Python and browser comparisons, and transplant parity. The full command also regenerates the English evaluations, frozen 1.4 reference, damage controls, 45 transition fits, combined study and browser lab. It writes into the extracted folder, so use a separate copy if you want to retain all recorded timings and the original SHA256SUMS. It does not replace the six trained language checkpoints.

Individual tasks are `language`, `reference`, `transition`, `combined` and `lab`. They use the outputs of earlier stages when applicable. The complete order is defined in [run.py](run.py). [The transplant guide](transition/README.md) gives lower-level commands, transfer assumptions and limits. The [1.3 reference study](https://github.com/f2i-com/neuralautomata.com/tree/f3c8a0e01b5c81d6f3c9f94e9a9b01364ca6cacb/experiments/recall-nca-1.5/reference) remains available with 1.5.

## Retrain the text network separately

~~~sh
python -B train.py --out repeat --seeds 0 1 2 3 4 5 --device cuda:0
~~~

Choose `--device cpu` on a machine without CUDA. Each checkpoint is a JSON file containing complete weights and metadata. A run stops at an existing seed file. Restart with the remaining seed numbers or a fresh directory. To evaluate newly trained weights, use a separate copy of the study with the new directory named `runs`. The bundled browser comparison uses seed 1. Regenerate it with `python -B run.py lab` in the separate copy. Losses and weights may vary across hardware or numerical libraries.

### Training design

* Seed zero was a development check. The declared comparison uses seeds 1–5. Each run draws from a fixed pool of 32,768 generated examples using 1,050 minibatches of 128, or 134,400 example presentations. The optimiser is AdamW at 0.007. Each run saves its final weights. The development pool contains 2,048 examples. The generators use 61051 for training and 61052 for development.
* The parser has a 340-entry vocabulary with 24-dimensional embeddings. Each position in the 32-token padded input sees seven consecutive embeddings. A 96-unit ReLU layer feeds three role scores at every position. Max pooling across non-padding positions feeds five speech-act and seven field scores, including an unspecified field. Training minimises twice the role cross-entropy plus the two sentence cross-entropies.
* We count 25,839 learned language parameters. The five recorded runs on a GeForce RTX 5090 took about 3.5–7.9 seconds each after pool generation, including validation. [training.csv](results/training.csv) records the exact times, checkpoint hashes, validation scores and paired frozen weights.
* The generated inputs are abstract role sequences. [pools.json](results/pools.json) records 28,535 distinct training inputs. The development pool includes 338 sequences also present in training. Treat validation as an engineering check. The authored conversations are the substantive tests. The audit regenerates both pool hashes and compares PyTorch with the NumPy decoder on 256 examples per evaluation seed.
* The cellular rule and 154-parameter value reader use the matching 1.5 seed. The included [frozen code](frozen/recall.py) has a relative import for packaging. The baseline retains the original language weights, the original browser engine and matching evaluation inputs. The new text layer is trained independently of the NCA. Speech framing, explicit correction rules, topical reference, speaker tracking and rejection policies are engineered.

## Reading the evidence

[Evaluation code](evaluate.py) supplies only utterances and question text to inference. Earlier annotation files use an independent scoring table. Later dialogues carry a single expected answer outside each question. Every dialogue starts from empty state. We treat five replays of one question as correlated. No uncertainty estimate assumes 300 distinct questions.

| File | Protocol |
| --- | --- |
| [paired.csv](results/paired.csv) | Replays of the prior 1.5 tests, available during development |
| [initial.csv](results/initial.csv) | First 1.6 attempt on the independently prepared first panel |
| [heldout.csv](results/heldout.csv) | Revised version on that same panel, retained as a regression |
| [final.csv](results/final.csv) | Revised version on a second independently prepared panel |
| [combined.csv](results/combined.csv) | The complete six-stage comparison, with six omission controls |
| [combined_trace.csv](results/combined_trace.csv) | Original eight-source value predictions alongside a two-source transition diagnostic |
| [transition/summary.csv](transition/summary.csv) | Frozen, threshold and learned methods with different access to the grid |

Each English table has a matching `_turns.csv` containing the accepted or rejected parse, value, source, answer and probability. The comparison labelled **1.6 no context** removes conversational topic, referent links and subject/field inheritance. It retains speaker labels, learned token roles, typed values, the grid and explicit matching of quoted withdrawals. The first attempt is recoverable from [first_pass.py](first_pass.py). The revised [dialogue.py](dialogue.py) adds context for two-person pronouns and recognises whole-claim retractions. Both panels have fixed hashes checked by the evaluator. See the [first panel](heldout/README.md) and [final panel](finalpanel/README.md).

The combined test uses four populated fields per subject and two initially unknown fields. Its two-speaker timing diagnostic uses the first two banks of the selected field. A separate third speaker reports locations. The projection diagnostic reads recent observations, upstream neighbours and the input corner. No future state or truth label is passed to the inference function. Ground-truth motion is measured on a separate future branch in the transition study. This diagnostic is a research comparison, separate from the eight-source language lab.

## Offline checks

~~~sh
python -X utf8 -B viewer/test_viewer.py
python -X utf8 -B viewer/test_viewer.py --browser firefox
python -X utf8 -B viewer/test_viewer.py --browser webkit
~~~

These checks require Python Playwright and the corresponding local browsers. Use `--executable` if the Playwright binary is in another directory. The desktop and touch tests run without networking. The [lab guide](viewer/README.md) documents the WebKit in-memory loading path. The final HTML embeds two conversation engines, the transition engine, the interactive controls, styles, fonts and licences.

[verify.py](verify.py) matched 1,692 turn parses across 215 browser prompts, including declined lines. All 214 scored answers agreed and one invalid question was rejected in both implementations. The maximum probability discrepancy was below 0.000000000000003. The [separate transplant comparison](transition/verified.json) covered 7,475 frames. All top answers and status labels agreed within the stated numerical threshold for probabilities.

Use `python -B bundle.py` to package the study and check internal links and file integrity. The zip includes a SHA256SUMS manifest. Local transcripts, training reruns in separate folders and scratch files are excluded.
