# Language NCA 1.2 browser lab

Open [Language NCA 1.2.html](Language%20NCA%201.2.html) in a current browser. The file includes both decoders, the cellular update rule, fonts and licences. It runs on the CPU without a server. For development, open [index.html](index.html) alongside its scripts and assets.

![Language NCA 1.2 comparing plans on a six-read question](preview.png)

## Change the wording

Start with **Paths**. The same six-read question has four constructed forms. Each uses the same nested description of a person and the same reports. Training included “call home” on shorter paths. Six-read questions were held out. The lab illustrates transfer to longer paths. These presets cannot establish performance on unseen wording.

| Preset | City request |
| --- | --- |
| Original | Where does … live? |
| Call home | Which city does … call home? |
| Home city | Tell me the home city of … |
| Living | Where is … currently living? |

Switch between forms and compare the plans below the question. Both rows use an exact store, so any difference in the answers here comes from the plans. The **1.2 memory path** shows the actual reads using cellular memory. A correct six-read path ends at a city. A path that stops at Vera has found a person but missed the final city lookup.

Select a step on the graph, replay the reads, or use the arrow buttons. In **Evidence**, switch between decoders to see the outputs for individual words. Version 1.2 takes one starting name from the registry. The decoder uses context to identify links and the target. The plan puts the target field last, even if the question mentions the city before the person. The 1.1 decoder emits plan elements in word order.

Edit the question and press Enter to try your own phrasing. The reset arrow restores the selected preset. **Save trace** downloads the last evaluated inputs and full output as JSON, including both plans and word decisions.

## Change the evidence

Choose two to six reads. Change the city on Alice’s route or reroute Lance through Dana. When the question asks for a city on Dana’s route, editing the city on Alice’s route should leave the answer unchanged. Remove a link or add a conflicting report to test where the read stops. Missing and disputed links are mutually exclusive.

**Middle** keeps eleven reports fixed. Choose a verb to change the second step of a four-read question. The separate control deliberately skips that step. Its three reads always take Lance to Alice, then Mara, then Darwin.

| Middle verb | Intended four-read path | Deliberate shortcut |
| --- | --- | --- |
| helps | Lance → Alice → Orla → Rafi → Perth | Darwin |
| trusts | Lance → Alice → Dana → Edda → Hobart | Darwin |
| follows | Lance → Alice → Mara → Otis → Sydney | Darwin |

## Check which way the relationship runs

Choose **Direction** or open [the direction experiment](Language%20NCA%201.2.html#direction). Every graph arrow follows the reported fact. Changing the question changes which arrows the reader selects.

| Question | Intended answer |
| --- | --- |
| Who does Alice trust? | Dana |
| Who is trusted by Alice? | Dana |
| Who trusts Alice? | Lance |
| Where does the person Alice follows live? | Darwin |
| What city does the person Alice follows call home? | Darwin |

Select **Who trusts Alice?** and turn on **Add another match**. Jin reports that Orla trusts Alice. The inverse lookup scans all registered records and returns the known matches, Lance and Orla. They share one logical step even though the scan checks multiple addresses. People outside those reports remain unknown. The two outgoing questions about Alice still point to Dana.

## Inspect the memory

**Cell grid** replays the final write to one source, person and field. Each cell displays the largest channel magnitude. Switch between the stored value and travelling pulse, then drag the slider or select a cell. The bottom-right cell receives the signal on tick seven. The values measure activation strength. They do not estimate answer confidence.

The lab supplies structured writes, registered names, plan execution and response templates. A match between 1.2 cellular and exact reads leaves the advantage of propagation unresolved. These controlled examples illustrate how the model behaves. Use the evaluation results for accuracy estimates.

## Build and test

From the Language NCA 1.2 experiment directory, run the following commands.

```sh
python -B viewer/pack.py
python -m pip install playwright
python -m playwright install chromium firefox webkit
python -B viewer/test_viewer.py --browser chromium
python -B viewer/test_viewer.py --browser firefox
python -B viewer/test_viewer.py --browser webkit
```

Use `--browser chrome` for installed Chrome or `--executable PATH` for another Playwright browser executable. Add `--capture` to refresh the preview. The tests compare the packaged bytes with the sources, open both entry points with network requests blocked and exercise the offline lab’s questions, model comparisons, graph, controls, grid and narrow layouts. Chrome also checks the downloaded trace.
