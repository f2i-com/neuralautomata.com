# How well does Recall 1.11 retain the same facts?

**The stores tied on all 164 probes.** Language 1.1 and each of the five released Recall 1.11 readers reproduced every expected address, relation and returned value. Both handled real overwrites after 32 intervening writes. This comparison provides no evidence of better retention than Recall 1.11.

## Paired histories

The [evaluation](eval/recall_control.py) builds 24 worlds with four paths at each depth from one to six. It shuffles the initial writes, varies names, sources and relations, and ends every path with a city. Each reader receives the same typed commands in the same order. Each probe uses a supplied start and field sequence. Every subsequent address comes from the system's own previous read.

| Successive probe on the same history | Language 1.1 | Recall 1.11, each seed |
|---|---:|---:|
| Initial path | 24/24 | 24/24 |
| After 32 writes about unrelated subjects | 24/24 | 24/24 |
| Same source replaces the destination city | 24/24 | 24/24 |
| Another source reports a different city | 24/24 | 24/24 |
| Second source withdraws its claim | 24/24 | 24/24 |
| Original source withdraws its claim | 24/24 | 24/24 |
| Penultimate relation is rewritten to point to a new person with a third city | 20/20 | 20/20 |

One-step paths have no relation to redirect. The [raw results](results/recall-control.json) retain each expected and actual trace. The reference replays typed events into an independent dictionary for scoring. The 164 probes share histories and the five reader seeds see the same 24 worlds.

## What the comparison isolates

Both systems have 4 × 4 grids and receive seven ticks per write or withdrawal. Recall runs the original session's `put` followed by six silent ticks. Its default `ask_path` runs on a copy, including seven routed ticks per read, the released neural readout, learned controller and evidence checks. Probes leave future writes unaffected. Language uses its [learned local write rule](CELLS.md) and reads the southeast cell immediately with explicit source aggregation and path execution. Both use exact address keys. The adapter translates the city field to Recall's `lives`. The two systems receive slot names directly. No prose parser, question decoder, source attribution score or latency comparison is involved.

Recall allocates 16 people × 6 fields × 8 sources with 28 float32 channels per cell. The persistent bank occupies 1,376,256 bytes. Language supports 12 people × 6 fields × 4 sources with 13 float32 channels per cell. It allocates 832 bytes per touched address, reaching 31,616 bytes in these runs and 239,616 bytes at capacity. These totals exclude registries, Python containers, scratch buffers and model parameters. The different capacities, sparse allocation and read protocols limit cost comparisons. Neither system was tested here beyond the common address range.

## Reproduce

Place the released `recall-nca-1.11` directory beside `language-nca-1.1`. From the latter directory run `python -B -m eval.recall_control` with NumPy installed. The script verifies the Recall manifest and every listed file before loading the original readers. It uses world seed 110111, Recall seeds 1–5 and the frozen Language cell weights. It rewrites the results JSON without training or downloading anything.
