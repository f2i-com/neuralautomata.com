# Unseen name pairs

[Run Recall NCA 1.2 offline](Recall%20NCA%201.2.html) · [Preview](preview.png)

Open the standalone HTML in a modern browser. The file contains fifteen trained checkpoints and computes fresh predictions locally. You can try every pair of the six names, either order, any two of the four colours, and either question. For each comparison the app selects two seed-1 checkpoints trained without that pair in either order. Changing the pair may also change which fold and weights are active.

## Try an intervention

1. In the opening example, Will likes red and Bill likes blue. Ask about Will, then Bill. Compare how the two readers respond to the changing name.
2. Swap the colours while keeping the question fixed. Reverse the facts to change the order without changing who likes which colour.
3. Choose **Check all swaps** to run the eight combinations of name order, colour assignment and query. Matching colours give four distinct questions instead. The table always uses tick 15, including when playback is paused at an earlier tick.
4. Select tick 12 and switch the queried name. The question enters at tick 7. It needs six hops to reach the lower-right reader, so neither model can change its prediction yet. Step through ticks 13 to 15. **Cut messages** reruns all 15 ticks without neighbour communication.
5. Select a cell to see its activity in both models. **How it works** shows the actual eight-bit name patterns, highlights differences and counts how often each two-bit column occurs.
6. Switch **Shared bits** to **Unequal codes** in the 1.2 heading. The second model was trained separately. The comparison and any open swaps table update immediately. The 1.1 baseline stays the same.

## What the numbers mean

Each panel shows one model's most likely colour and four probabilities for the selected tick. The tick-15 check or cross indicates agreement with the supplied facts. The expected colour is computed separately in the interface. The inference function receives the eight word IDs, the model choice and the intervention flag. No answer label goes into the model.

The top-left input and lower-right reader have corner marks. Processing and memory tiles share the same fixed 0–1 colour scale. The values are root mean squares over 19 channels and, for 1.2, all eight copies. The reader averages the eight raw class scores before the softmax.

Both 1.2 models share weights across the bits. In **Shared bits**, every pair of Walsh codes has two columns of each type (00, 01, 10 and 11). Permuting columns can turn one pair into any other. In **Unequal codes**, each of the 15 pairs has a distinct combination of these counts even after allowing for reversed name order. A held-out pair therefore presents a new mix of inputs to the shared reader. This lab tests a fixed two-fact language and shows one seed per fold. Consult the [study](../README.md) for the full evaluation.

## Rebuild and test

Run from the 1.2 experiment folder.

~~~powershell
python -B export.py
python -B verify_engine.py
python -B viewer/pack.py
python -X utf8 -B viewer/test_viewer.py
~~~

The export and numerical comparison require PyTorch, and the comparison also uses Node.js. Packing requires only Python. The offline browser tests use Python Playwright with Chrome, cover desktop, tablet and two touch phone widths, and regenerate the preview. The [Neural Automata mark, bundled fonts and licences](assets/) are included in the standalone file.
