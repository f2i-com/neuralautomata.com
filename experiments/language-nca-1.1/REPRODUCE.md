# Run Language NCA 1.1

## Try a six-read conversation

The [standalone lab](viewer/Language%20NCA%201.1.html) opens locally. No installation or network connection is required. Select **Middle read** to change just one word, or **Linked facts** to change the evidence. The [viewer guide](viewer/README.md) explains the controls and browser checks.

For your own statements, open a terminal in this directory. The tested environment used Python 3.11.6, PyTorch 2.11.0, NumPy 2.4.3, Tokenizers 0.22.2 and Node 24.19. The CPU is sufficient for inference. Node is needed for JavaScript parity checks.

~~~sh
python -m pip install -r requirements.txt
python -B -X utf8 chat.py --demo
python -B -X utf8 chat.py --names Lance Alice Orla Rafi Edda Vera --sources Mia Jin
~~~

Try the following lines in order. Each statement is interpreted by the original trained writer. The new planner sees only the question and registry. Every result comes from the same cellular grid until you enter `/reset` or `/quit`.

~~~text
Mia: Lance trusts Alice.
Mia: Alice helps Orla.
Mia: Orla follows Rafi.
Jin: Rafi trusts Edda.
Jin: Edda helps Vera.
Mia: Vera lives in Perth.
Where does the person the person the person the person the person Lance trusts helps follows trusts helps live?
Mia: Correction, Vera lives in Hobart.
Where does the person the person the person the person the person Lance trusts helps follows trusts helps live?
~~~

Expect Perth, then Hobart. A second source asserting Sydney creates a conflict. The demo also tests withdrawal. Use a question mark for questions. Check the printed writes, especially when changing the phrasing.

## Verify the release

~~~sh
python -B -X utf8 verify.py
python -B -X utf8 bundle.py
~~~

The first command checks hashes, the HTML build, the selected planner on all 3,372 questions, the controlled paths and the test suite. An extracted ZIP also contains a SHA256SUMS file checked by this command. The second command builds a portable ZIP excluding training caches. The archive is deterministic in the tested environment.

## Repeat measurements

Run these commands in a separate copy to preserve the original files. They write into results. For a bitwise check of the distributed files, run the verifier before regenerating measurements. Wall-clock results, numerical rounding and compressed file bytes can change between systems.

~~~sh
python -B -X utf8 freeze.py
python -B -X utf8 -m eval.score
python -B -X utf8 -m eval.writers
python -B -X utf8 -m eval.browser
python -B -X utf8 -m eval.regression
python -B -X utf8 -m eval.middle_audit
python -B -X utf8 -m eval.signal
python -B -X utf8 train_cells.py --measure
python -B -X utf8 -m eval.curriculum
~~~

- The score command evaluates all fifteen adaptations and the original pilot. Append `cpu` to force CPU decoding. The release used CUDA for the full panel and independently repeated the chosen model on CPU.
- The writer command rechecks the embedded pilot against [cached actions](fixtures/writers.jsonl.gz) and replays all five sets of writes. To regenerate every action from the original checkpoints run `python -B -X utf8 -m eval.writers --generate` with the adjacent 1.0 training directory and five phase-four checkpoints. The same dependency applies to `python -B -X utf8 -m eval.middle_audit --full-archive`. The default commands use bundled evidence.
- The browser check executes the actual JavaScript under Node and compares both decoders on 600 fresh questions and 72 independent questions. It also checks the three middle-verb choices. The [browser guide](viewer/README.md) covers Playwright tests for both entry points.
- The [Recall comparison](RECALL-CONTROL.md) can be rerun with `python -B -X utf8 -m eval.recall_control` if the published [Recall NCA 1.11 directory](https://github.com/f2i-com/neuralautomata.com/tree/45dced43df5020ede7e8a86e06e6dd25a00405b6/experiments/recall-nca-1.11) is alongside this one. Its probe traces are included.

## Retrain in a separate copy

The original 1M model and tokenizer are embedded in the first line of viewer/weights.js. The training programs overwrite adaptations, metrics or cell weights. Keep the distributed freeze record with the original copy. Retraining is a new run, so the release checksums should not be expected to match.

~~~sh
python -B -X utf8 train_plans.py
python -B -X utf8 train_cells.py
python -B -X utf8 export.py
python -B -X utf8 viewer/pack.py
~~~

For just the chosen recipe, use `python -B -X utf8 train_plans.py --kinds extended --seeds 11`. The full training command saves all 15 configurations. Training uses CUDA when available. A CPU fallback is supported. Losses and training times can vary across hardware. To evaluate new runs in an experimental copy, rename its freeze.json to the original record's backup name, then use `python -B -X utf8 freeze.py --initialize` to record new input hashes before scoring. The wording panel is now known. Use a new independent panel for future model selection claims.
