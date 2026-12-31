# How much does persistent state help?

A reader can give a perfect answer within a visit, then forget everything when the app closes. This experiment asks two distinct questions. Does saving the recent context solve that? What if edits eventually push old facts out of the saved window?

Across 48 generated worlds, the learned grid, Recall 4.3, a Transformer backed by a compact fact table, and the table alone all recovered every requested fact and intermediate step. Saving the Transformer’s most recent 40 writes worked on short histories. After 120 writes, it solved **225 of 480** paths. An exact dictionary built from those same 40 records gave identical predictions, including each point where a missing fact stopped the lookup. **The choice of which records to preserve explains the difference on this test.** It offers no evidence that neural cells outperform ordinary structured storage.

## Results

Each cell counts fully correct paths out of 480, including a correct stop on a missing fact. There were ten questions in each phase per world, two at each depth from one through five reads. The last two columns use the same paths and the same underlying facts before and after reopening the app.

| Reader | Missing | Filled | Edited | Reopened | 120 writes | Reopened again |
|---|---:|---:|---:|---:|---:|---:|
| Learned grid with sleep | 480 | 480 | 480 | 480 | 480 | 480 |
| Recall 4.3 with saved cells | 480 | 480 | 480 | 480 | 480 | 480 |
| Transformer, current visit only | 480 | 480 | 480 | 0 | 225 | 0 |
| Transformer, saved recent writes | 480 | 480 | 480 | 480 | 225 | 225 |
| Transformer, saved latest value per key | 480 | 480 | 480 | 480 | 480 | 480 |
| Exact lookup, latest value per key | 480 | 480 | 480 | 480 | 480 | 480 |
| Exact lookup, saved recent writes | 480 | 480 | 480 | 480 | 225 | 225 |

All misses in these runs were “unknown” responses. When the temporary reader reopened with an empty input it abstained appropriately, but scored zero on persistence. After overflow the saved recent-history reader recovered 81, 50, 36, 28 and 30 exact traces out of 96 at depths one through five. The cases reuse worlds and questions. Treat these numbers as paired measurements from one seeded experiment.

## What was measured

[The generator](protocol.py) draws random records for six people. Friend and mentor point to people. City, job and preference each use a vocabulary of six values. The first 24 facts omit every city. The next six fill those slots. Six more corrections replace each city with a different value. The same ten queries end in city through the first four phases. A new visit then adds 84 random replacements, including relationship changes. Ten new queries end in any of the three attributes. Reopening clears temporary context and reloads each persistent state. Only writes take up slots in the 40-record window.

All readers receive the same person and field sequence, with one query at a time. Each response selects the next person. No correct intermediate labels are fed to the readers. The scoring key independently searches the raw log in reverse. Intermediate predictions and final answers are both recorded. A path can revisit the same person. The task tests repeated reads from trained fields, without assessing English interpretation or a Transformer’s ability to invent a plan independently.

- [The grid runner](grid.mjs) sends the same typed writes to the competitive map. Its 256 neurons adapt 16,384 prototype components online. It ranks occupied cells, verifies the key and current generation, and follows the returned value. Each of 48 worlds starts with a new grid. Sleep runs after every phase’s questions, for 288 passes in total. Each of 96 reopenings loads a JSON snapshot into a new instance. The grid made 8,640 individual probes. It found the right value on the first candidate for all 8,160 available facts and stopped correctly at 480 missing facts. This small, undamaged workload uses only 30 distinct keys per world. The [separate grid study](../memory/README.md) measures the contributions of learning, replay and damage repair.
- [Recall](cells.mjs) uses the shipped 19,026-weight portable cellular model through the conversation API, including its spelling tables, correction handling and protected memory. Known typed operations become canonical statements and questions. Every update to an existing field is marked as a correction. Reopening serializes the actual session to JSON, resets it and loads it again.
- [The conventional reader](transformer.py) is a 140,633-parameter causal Transformer with four layers, four heads, width 64, feed-forward width 128 and learned positions. One record is one token formed by adding person, field, value and position embeddings. It reads 40 left-padded records and a query with a blank value. The final position predicts one of 24 values or unknown. Training used 4,500 AdamW steps with 192 online examples each, a fixed schedule and one seed. The final checkpoint scored 3,840 of 3,840 mixed single-read development examples. All three policies share exactly the same weights.
- Current-visit context resets at reopening. Saved context serializes the latest 40 typed records in order. Compact storage overwrites values in a dictionary and serializes the resulting records. The compact Transformer attends over every current record, up to 30. An exact dictionary also reads this state directly. The second exact control builds a dictionary from only the saved 40 records.
- Parameter counts describe the tested readers alone. The conversational planner is excluded from every row. The readers differ in input representation, training and parameter count. The controlled comparison is between context policies on the **same** Transformer. The tables use explicit keys, which makes them especially strong controls for this narrow task.

## Cost of a read and a save

The median time for one complete query on the filled phase was 0.046 ms for the Node grid, 2.39 ms for the Node Recall session, 1.46 ms for the compact Transformer in single-threaded CPU PyTorch, and about 0.001 ms for direct Python dictionary lookup. Times cover 460 unbatched queries per reader after excluding the first two worlds. The timer includes Recall’s statement handling and the Transformer’s input tensor preparation. It excludes writing, sleep, saving, model loading and building each engine’s context. The grid ran separately on the same seeded inputs. Different runtimes and work per call limit direct speed comparisons.

Grid snapshots averaged 45,697 bytes including learned prototypes, literal values, copies and labels. Recall has 61,440 bytes of float32 cell state. Its complete JSON saves averaged 332,766 bytes across 96 reopenings, including metadata, labels, protection and decimal encoding. The recent and compact lists of integer triples averaged 322 and 255 JSON bytes respectively, with a fixed vocabulary outside the lists. Temporary context saved zero bytes. The tasks differ in supported features. These sizes exclude pretrained weights, working memory and application code. At four bytes per parameter, the raw reader weights occupy 76,104 bytes for Recall and 562,532 bytes for the Transformer.

## Reproduce

[Detailed scores and timing](results.json) · [All paths](traces.csv) · [Training curve](training.json)

Run the offline consistency checks from this folder with Python 3.11. They verify the archived rows, answers, state limits, exact controls and summary counts without retraining.

```sh
python -B verify.py
```

With Node 24 installed, use `python -B verify.py --replay-grid` to run the actual grid and check all 2,880 archived paths and probe counts. The grid column was added to the existing six-reader measurements with `python -B evaluate.py --grid-only`. This option checks the worlds and targets, then replaces only grid measurements. The full evaluation below includes all seven readers.

For a fresh run in a copy of this folder alongside the included Recall modules, use Node 24 and PyTorch 2.11. Training writes a temporary checkpoint named `local.pt` and replaces the training report. Evaluation replaces the traces and summary. The recorded run used CUDA training and CPU evaluation. Use `--cpu` on the training command to force CPU training. Different hardware and kernels may yield different results. The verification script also checks the specific equalities observed in this archived run.

```sh
python -B transformer.py
python -B evaluate.py
python -B verify.py
```

In the CSV, person IDs are 0–5. Path field IDs are 0 for friend, 1 for mentor, 2 for city, 3 for job and 4 for preference. Response IDs 0–5 are people, 6–11 cities, 12–17 jobs, 18–23 preferences and 24 unknown. The generator defines all labels. A trace ends at the first missing or non-person value.
