# Language NCA 1.1 browser lab

Open [Language NCA 1.1.html](Language%20NCA%201.1.html) in a current browser. The single file includes both decoders, the cellular update rule, fonts and licences. It runs on the CPU without a server. For development, open [index.html](index.html) alongside its scripts and assets.

![Language NCA 1.1 running a five-read question](preview.png)

## Try two experiments

**Linked facts** starts with five reads. Choose two or three to see the shorter training lengths, then four, five or six to test longer paths. Edit the city on Alice’s route or reroute Lance through Dana. Missing and disputed links are mutually exclusive. Select a person or city on the path, use the step buttons or replay the reads to see which reports supported each answer.

**Middle read** keeps all eleven reports fixed. Choose a verb to change one word in the four-read question. The control deliberately skips read two. Its three steps always take Lance to Alice, then Mara, then Darwin. The separate 1.0 row runs the original question decoder.

| Middle verb | Four-read path | Deliberate shortcut |
| --- | --- | --- |
| helps | Lance → Alice → Orla → Rafi → Perth | Darwin |
| trusts | Lance → Alice → Dana → Edda → Hobart | Darwin |
| follows | Lance → Alice → Mara → Otis → Sydney | Darwin |

In either experiment, type a question using people in the current reports and press Enter. Try “Who does Lance trust?” or “Where does Mara live?” in Middle read. A custom question may follow a different path or produce no usable plan. **Reset question** restores the current preset. **Save trace** downloads the settings and full model output as JSON.

## What the lab measures

- **Evidence** shows the reports, plans and local word decisions. The 1.1 decoder emits proposed plan elements in word order. A validator checks the resulting plan. An executor follows each returned name up to six reads. The lab provides structured writes, registered names and response templates.
- **Compare readers** runs the 1.1 plan against both cellular and exact memory. Comparing both exact-store rows isolates the effect of changing the decoder. Equal answers across stores leave the advantage of propagation unresolved. These constrained examples illustrate mechanisms and failure modes. Use the experiment’s evaluation results for accuracy estimates.
- **Cell grid** replays the final write to one source, person and field. Each of the 16 cells displays the largest channel magnitude. Switch between the stored value and the travelling pulse, then drag the slider or select a cell. The bottom-right cell receives the signal on tick seven. The values measure activation strength. They do not estimate confidence in an answer. See [the cellular memory notes](../CELLS.md).

## Build and test

From the Language NCA 1.1 experiment directory, run the following commands.

```sh
python -B viewer/pack.py
python -m pip install playwright
python -m playwright install chromium firefox webkit
python -B viewer/test_viewer.py --browser chromium
python -B viewer/test_viewer.py --browser firefox
python -B viewer/test_viewer.py --browser webkit
```

Use `--browser chrome` for installed Chrome or `--executable PATH` for another Playwright browser executable. Add `--capture` to refresh the preview. The tests compare the packaged bytes with the sources, open both entry points with network requests blocked, and exercise the offline lab’s questions, graph, controls, grid and narrow layouts. Chrome also checks the downloaded trace.
