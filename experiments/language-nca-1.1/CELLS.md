# Does the city survive the journey?

Tell the grid that P2 lives in Perth. Seven ticks later, only the bottom-right cell is allowed to answer. The learned 1.1 update recovered every city in 192 clean single-record trials. A fixed local copy rule also got all 192. The untrained gates got none.

This is a hybrid result. The experiment gives the grid the correct typed command, chooses an address explicitly and decodes a categorical value from the far corner. It tests transport and retention independently of how well the language model understands the sentence.

## What changed from Language NCA 1.0?

The small 1.0 browser checkpoint compressed a command into an unstructured vector and updated one shared 4 × 4 × 32 state. Its [single-record diagnostic](https://github.com/f2i-com/neuralautomata.com/blob/main/experiments/language-nca-1.0/results/memory/pilot-1M-swapped-11-base/diagnostic.json) returned Conflict in all 192 seven-tick trials.

Version 1.1 gives each combination of source, subject and field its own 4 × 4 plane. A plane stores a categorical answer independently, including a channel for retraction. An edit activates one plane and leaves the others untouched. Once the pulse has passed, a stored value remains fixed until a new pulse arrives. This design changes the representation, addressing, update rule, training loss and readout together. The gain over 1.0 cannot be attributed to training alone.

| Intervention during a fresh write | Learned 1.1 | Fixed copy | Before training |
|---|---:|---:|---:|
| Stop after 1, 4 or 6 ticks, each | 0/192 | 0/192 | 0/192 |
| Allow 7 or 14 ticks, each | 192/192 | 192/192 | 0/192 |
| Block the input cell | 0/192 | 0/192 | 0/192 |
| Block one interior cell, index 6 | 192/192 | 192/192 | 0/192 |
| Block the entire diagonal at indices 3, 6, 9 and 12 | 0/192 | 0/192 | 0/192 |
| Block the output cell | 0/192 | 0/192 | 0/192 |

Each condition enumerates four speaker slots, twelve person slots and four cities. The same 192 combinations recur across conditions. These are exhaustive checks of a narrow task. See the [raw rows](results/cell-city.csv), [measurements](results/cell-metrics.json) and [tests](tests/test_cells.py).

### A useful failure

An interrupted edit can leave a convincing old answer. After a completed Perth write, cut the diagonal and send Hobart. Cell 15 still says Perth. Both the learned rule and fixed copy missed all 100 such edits. No acknowledgement or revision number warns the reader that the last write never arrived.

In a separate 100-world test per condition, the grid received 284 unrelated commands, filling every address outside the protected subject and field. Its original plane remained byte-identical. Both trained and fixed rules got 100/100 at every measured delay, after a same-source edit, during a second-source disagreement, after withdrawing the competing source, after erasure and after restoration. The untrained gates returned Unknown, which accidentally passed the erasure check. Preserving an inactive plane is a consequence of the architecture. It does not demonstrate resistance to interference in a shared latent memory. See the [retention log](results/cell-retention.jsonl).

## What the rule learns

Each cell stores 13 FP32 channels. Channel zero means a retracted record. The remaining channels are local indices in the selected field's vocabulary. A write injects a one-hot pulse at cell 0 on the first tick only. On later ticks each channel takes the maximum of the previous tick's north and west pulses. Outside the boundary the input is zero. There are six edges from the northwest to the southeast. All cells update synchronously.

The rule shares four scalar parameters across all cells, addresses and categories. For incoming vector `u`, stored vector `x` and scalars `a, b, c, d`, each tick computes

~~~text
pulse = tanh(max(0, a × u − |b|))
gate  = tanh(max(0, c × max(pulse) − |d|))
next  = x + gate × (pulse − x)
~~~

With zero input both the pulse and gate are exactly zero. Each command starts a fresh pulse buffer. The selected plane persists. A retraction propagates the tombstone through the same channel update as an ordinary edit. The fixed control copies incoming channels above 0.5 and fully replaces a cell when any such channel arrives. The untrained control uses the same recurrence with its initial parameters.

A read examines only cell 15 in the relevant source planes. A nonzero winning channel above 0.5 supplies a value. A winning tombstone or insufficient activation supplies no evidence. The source aggregator reports Unknown when no evidence survives and Conflict for distinct active values. These decisions, the slot allocation and the use of a returned person as the next address are explicit. Reads add no update ticks. The 1.0 read mechanism also consumed a separate tick budget. Comparing their latencies would conflate those protocols.

[Training](train_cells.py) used Adam on CPU with learning rate 0.025, seed 111, 320 batches of 96 streams, three commands per stream and two silent ticks after each seven-tick command. Valid pulses had uniform amplitude from 0.65 to 1. Weak impulses occurred with probability 0.25, with uniform amplitude from 0 to 0.30 and unchanged target. After the first write every fifth stream used the retraction channel for later commands. The loss sums squared channel errors at the corner plus 0.1 times the mean across cells. Gradients pass through pulses, delays and earlier writes. Development seed 112 scored 25/288 correct channel patterns at initialisation and 288/288 after training. See the [curve](results/cell-training.json) and [weights](weights/cells.json).

The two successful rules behave differently on ambiguous amplitudes. In 0.05 increments the trained rule first changed Perth to Hobart at 0.35. The fixed control switched at 0.55. The interval between 0.30 and 0.65 had no training examples or specified target. These thresholds describe sensitivity, not an accuracy win.

## Storage and cost

- One addressed plane uses 16 × 13 × 4 = **832 bytes** of persistent array data. A six-write chain at six distinct addresses uses 4,992 bytes. With all 4 × 12 × 6 planes active, the maximum is 239,616 bytes. The old shared grid used 2,048 bytes regardless of the record count.
- A transient pulse takes 832 bytes, plus boundary padding, update temporaries and instrumentation. The Python implementation allocates only touched planes, including tombstones. Array counts exclude address keys, the registry, decoded commands, Python or JavaScript objects and the optional animation histories. The four shared FP32 scalars take 16 bytes.
- A seven-tick command updates 112 active cells. One local timing run measured about 149 microseconds for a trained write and 5 microseconds for a read across sources. Timings include diagnostic frames. They are medians of five batches of 192 operations after one warm-up. See [latency](results/cell-latency.json) for the machine-dependent measurements.

## Reproduction

From the experiment directory, the first command retrains the cell rule and refreshes its embedded browser coefficients. The second regenerates the independent runtime checks. The third includes 72 Python and JavaScript trace comparisons at four budgets, with absolute tolerance 0.000001 for pulse and latch amplitudes.

~~~sh
python -B -X utf8 train_cells.py
python -B -X utf8 train_cells.py --measure
python -B -X utf8 -m unittest discover -s tests -p test_cells.py
~~~

A second CPU run reproduced the JSON weights, training curve and [JavaScript rule](viewer/cells.js) byte for byte. The [Python implementation](lnca/cells.py) and JavaScript share the same coefficients. The language decoder and cell rule are trained separately.
