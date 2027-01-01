# Corner replay

[Open the standalone viewer](Recall%20NCA%201.1.html) · [Preview](preview.png)

The viewer works without a server or network. It replays 2,100 measured PyTorch frames. Five seed-1 models see seven pairs of facts, two questions per pair and either connected or disconnected cells. The selector contains Will and Bill, the same pair after swapping colours, one deliberately selected failure per 1.1 model and a pair with matching colours. This is a demonstration set. The results table summarises the full 240 questions for three original 1.0 seeds and ten 1.1 seeds.

Try selecting the seventh word, then stepping until tick 13. The name enters at the top-left cell and has six hops to travel. Changing the queried name switches between recorded runs. The query effect itself stays the same because it measures the distance between the two runs. **Cut links** switches to a recording with no neighbour messages from tick 1 onward.

Processing, memory and signal values are the root mean square across channels of the corresponding field. Query effect uses the root mean square of channel differences over all available fields, including the outgoing signal when present. Its heatmap and chart use a logarithmic scale from 10⁻⁸ to 2 with zero shown separately. Activity magnitudes and gate probabilities are recorded to seven significant digits. Rule selection shows the processing cell’s full rule mixture for the selected tick.

Only the lower-right cell supplies the reader. The 1.1 reader uses its processing state and memory when available. It has no direct access to the outgoing signal. Intermediate probabilities are exploratory. The final tick is scored.

## Regenerate

From the 1.1 experiment directory, with the original 1.0 project alongside it, run

```powershell
python -B export_traces.py
python -B viewer/pack.py
python -X utf8 -B viewer/test_viewer.py
```

The exporter checks seed-1 classification counts, causal reach and end-of-sequence agreement on both connected and disconnected traces. The packer needs only Python. The last command uses Playwright and installed Chrome to exercise desktop, tablet and phone widths with networking disabled. The original [Neural Automata mark and fonts](assets/) are bundled with their licences.
