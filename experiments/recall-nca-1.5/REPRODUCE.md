# Running Recall NCA 1.5

Open [Recall NCA 1.5.html](viewer/Recall%20NCA%201.5.html) directly to try the model. That file contains the trained seed-one scorer, the language network, the eight-source grid, styles, fonts and licences. It requires no account, Python, server or network.

## Local session

Run the examples from the extracted 1.5 directory. The Python inference path uses Python 3.11 and NumPy, tested with NumPy 2.4.3. Training and comparing the original weights use PyTorch 2.11.0. The JavaScript comparison needs Node.js. Only the browser interface tests need Python Playwright and local browsers.

~~~python
from recall import Session

g = Session()
for line in [
    "Noor: Zoë trusts Émile.",
    "Ana: Zoë trusts Søren.",
    "Jin says Zoë trusts Émile.",
    "Noor: Zoë lives in Perth."
]:
    result = g.tell(line)
    if result["error"]:
        print(line, result["error"])
print(g.ask("Who does Zoë trust?")[0])        # Conflict
g.tell("Ana: I retract my claim about who Zoë trusts.")
print(g.ask("Who does Zoë trust?")[0])        # Émile
print(g.ask("Where does Zoë live?")[0])      # Perth
g.save("session.npz")
restored = Session.load("session.npz")
~~~

`tell` parses one historical turn. Its return value exposes the roles or a rejection reason. A rejected statement leaves the grid untouched. `ask` parses a question and returns the answer with the full vector of probabilities in `g.labels` order. A rejected question raises ValueError. Use the same checkpoint when restoring a session. `Session.load(path, net)` expects a trusted file containing the numeric grid, names and routing state. The checkpoint itself is separate.

## Commands

~~~sh
python -B run.py smoke
python -B run.py verify
python -B run.py language
python -B run.py study
python -B run.py reference
~~~

* **smoke** runs the eight unit tests and a conversation. **verify** adds the PyTorch audit and the JavaScript comparison.
* **language** runs both versions of the diagnostic English check and then the separate fresh cases. The first-pass parser is retained in [fieldtest/first_recall.py](fieldtest/first_recall.py).
* **study** recreates the 1.5 CSV files from the five comparison checkpoints. **reference** rebuilds the independent 1.3 measurements using the supplied frozen weight arrays. See [reference/README.md](reference/README.md) for provenance and optional checks against an original 1.3 directory.
* **full** runs all evidence generation and verification with the included weights. Run `python -B run.py full` from an extracted copy to keep the original results. Output files are replaced. The model checkpoints and labelled transcripts remain unchanged. Measured latencies vary.
* **lab** exports the browser engine, builds the self-contained HTML and verifies parity. Run `python -B run.py lab` after changing the model or browser code.

The published 1.4 site is separate. Its [source and checkpoints](https://github.com/f2i-com/neuralautomata.com/tree/main/experiments/recall-nca-1.4) remain reproducible using that version’s commands.

## Training a separate set of weights

~~~sh
python -B train.py --out repeat --seeds 0 1 2 3 4 5 --device cuda:0
~~~

Use `--device cpu` on a machine without CUDA. Training stops if the selected seed already exists. To resume, request only absent seeds. In a disposable extraction, the study reads `runs/seed-N.json`. Use a fresh sibling copy of the code with a new empty `runs` directory to evaluate a new training run. Preserve the supplied checkpoints for comparison.

Seed zero was a development run. We report seeds 1–5, all at fixed final steps, without test-based selection. The supplied CUDA runs used PyTorch 2.11.0+cu128 on a GeForce RTX 5090. The recorded intervals for seeds 1–5 range from 6.42 to 11.28 seconds each, including data generation and validation. CPU, library and device differences may change trained weights. Each [checkpoint](runs/) includes both sets of parameters, the evaluated action gates, the data fingerprints, the development scores and timing.

### Sentence network

[language.py](language.py) generates one short English sentence at a time. Seed 72001 supplies 16,384 training sentences, 72002 supplies 1,200 validation sentences and 72003 supplies 2,400 synthetic test sentences. Synthetic speaker and subject inventories are disjoint between splits. Training excludes the pair where the subject’s index modulo six equals the relationship index. That exclusion is a split check. Because names share one token, it does not measure whether the network learned separate name embeddings.

The training labels specify a four-way act, a six-way relationship and a role at every token. The 20-dimensional embeddings form a seven-word window around each position, followed by a 64-unit ReLU layer. One head labels tokens. A max-pooled head predicts act and relationship. The loss sums three cross-entropies. AdamW uses learning rate 0.009, batch size 128, 650 updates and sampling with replacement. A padded window contains at most 24 tokens. The separate name registry supplies the original surface spellings to the grid. No transcript is retained by the Python session.

### Memory network

The supervised sequence generator uses seed 73001 for 8,192 examples and 73002 for 1,024 validation examples. Each sequence concerns one address over ten turns, with one to eight available speakers, 28 possible objects and action proportions 4/7 reports, 1/7 withdrawals, 1/7 remarks and 1/7 questions. Some turns share a common candidate to include agreement. All model seeds share data pools and have different initialisations and sampled minibatches.

The local rule learns on a single addressed row group with eight speaker rows. The training loss is final-answer cross-entropy plus three times the mean over examples and steps of the squared error summed over all source and object components. AdamW uses learning rate 0.035, batch size 96 and 600 updates. [audit.py](audit.py) replays the data fingerprints and uses 2,048 independent memory sequences from seed 73003. All five models reached zero maximum bank error on that test.

Spatial mixing, the role-to-address mapping and signal routing are fixed. We train the local rule separately, then use it at every cell of the 4 × 4 grid. This is not end-to-end backpropagation from unstructured paragraphs through the grid. Horizontal and vertical upstream pulses coincide, so seven consecutive pulse positions suffice to represent the 16 messages. Silent ticks mix 80% of the local bank and 20% of the upstream mean. The input keeps its own memory. Python skips an exchange only on a spatially uniform field, and the browser represents unused fields as implicit zeros.

## Protocol and evidence

* [sources.csv](results/sources.csv) uses 12 histories at each of four source counts. Each has seven checks, including a previously unknown answer and a dissenting source. Suggestions carry the same candidate as the dissenter. The oracle reads the last relevant speaker action backwards and never participates in inference.
* [capacity.csv](results/capacity.csv) probes 4, 8, 16, 17, 24, 32 and 64 people. The matrix allocation has 16 cells × capacity × 6 relationships × 8 speakers × (12 + capacity) outputs × 4 bytes. This is 1,376,256 bytes at 16 slots and 14,942,208 at 64, excluding transient state, model parameters and Python overhead. The reported name sizes use a UTF-8 JSON representation. The 64-slot check uses an explicitly wider allocation with the same shared scorer.
* [edits.csv](results/edits.csv) tests each identity on a board holding 96 fields. [integrated.csv](results/integrated.csv) follows the complete mixed session and five paired omissions. A projection changes one specified source and field. A replacement clears all references to the old person. Tests and [Python code](recall.py) include save/reload, reversed donor allocation order and collateral checks.
* [damage.csv](results/damage.csv) covers 280 masks per seed, each with three exchange conditions and eight waits. From one settled association, linear mixing in silence can be computed as one coefficient per cell. The code checks this reduction against direct full-grid execution for the named masks and diagonals. Peak error was below 0.000001. Stability means correct at every tick from the selected probe through tick 128. An empty stability field denotes no initial loss. The independent frozen reference uses separate weights and a different clock.
* [retrieval.csv](results/retrieval.csv) compares the learned live update, protected reads and full-state temporary copies. Each schedule asks about one address, cycles all 96 fields, draws randomly or returns repeatedly to one address. Fifteen reports occur during the first 128 queries, followed by a separate write after 512. The same writes run on a silent shadow grid. The score excludes timing of the shadow and diagnostic full-board probes. The copy mode duplicates 1,376,256 bank bytes per read, plus metadata. The live mode keeps no backup.
* [The diagnostic English set](fieldtest/README.md) and [the later English set](fresh/README.md) include the authored inputs, expected answers, seed-level outputs and labelled failures. No human or model adjudicator intervenes after the output is generated. The small, related sets are descriptive and should not be pooled as independent trials.

## Browser verification

`python -B verify.py` uses Node.js to compare the 1.5 engine against Python on 512 generated parses and 137 questions and interventions. The largest probability difference was below 0.000001. All top answers agreed. Four cases had the top two scores within 0.000000001. Both implementations break exact ties by the original output order. The largest pre-query grid difference was below 0.000001. The browser stores float64 and the Python grid uses float32.

~~~sh
python -X utf8 -B viewer/test_viewer.py
python -X utf8 -B viewer/test_viewer.py --browser firefox
python -X utf8 -B viewer/test_viewer.py --browser webkit
~~~

The [lab guide](viewer/README.md) explains pointing the test runner at an installed browser executable. Chrome, Firefox and WebKit passed the offline checks at widths of 1366, 820, 375 and 320 pixels. The WebKit test supplied HTML in memory because local offline navigation can be blocked. Chrome and Firefox also tested the unpacked index at 820 pixels. The interface rebuilds a session after edits and uses separate probes for comparisons. Tests of continuous, unrolled state are in Python.

## Open questions

Can a sentence model recognise a correction with an unfamiliar modifier while still rejecting speculation? Can it resolve a reference using conversation context when several people are present? Can an identity encoder avoid exact slots without corrupting nearby names? The current findings are limited to the explicit registry, simple speaker semantics and the tested English. We have not evaluated a learned spelling-based allocator, alternative joint key designs or a training-loss ablation for query drift.
