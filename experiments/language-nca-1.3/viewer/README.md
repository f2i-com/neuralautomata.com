# Language NCA 1.3 browser lab

Open [Language NCA 1.3.html](Language%20NCA%201.3.html) in a current browser. The file includes model weights, the cellular update rule, fonts and licences. It runs locally on the CPU. For development, open [index.html](index.html) alongside the scripts and assets.

![Numbered links between the instructions and the memory path](preview.png)

## Try the first two reads

Choose **Nested** and three reads. The question describes the person *helped* by the person *trusted* by Lance. To find that person, first look up whom Lance trusts. Then ask whom that person helps. The last read asks for a city.

Select **Sequential** to put the operations in execution order while keeping the reports fixed. Increase the depth to six. The longer presets extend the path after the first two reads. They do not require reversing all six steps.

## Compare the plans

Select a plan row, then select a numbered word, a node or **Replay reads**. The numbers show when the selected plan uses each word. The graph follows the selected reader’s actual lookups. A gap or conflict can stop the trace before all planned steps have run.

| Plan | What the replay runs |
| --- | --- |
| 1.3 | The new decoder with cellular memory |
| 1.2 | The earlier decoder with an exact store |
| Literal | The decoded links in their order of appearance, with the target field last, using the exact store |

The three plan rows report answers from the same exact store. **Compare readers** also shows the 1.3 grid result. The two 1.3 rows isolate the effect of changing the memory store. Agreement on these examples cannot establish an advantage for cellular propagation.

The presets deliberately include an alternative route. In the unedited nested case, following the words in order takes Lance to Dana and Mara. Starting with trust takes Lance to Alice and Orla. The two routes end in different cities. Rerouting can make different plans give the same answer, so check the ordered fields as well as the answer.

## Change one thing

- Change the city on Alice’s route, reroute Lance, remove a link or add a conflicting report. The last two controls are mutually exclusive.
- Use **Edit question** to try one registered starting name and your own instructions. Press Enter to run the edit, Shift+Enter for a line break or Escape to cancel. The reset arrow restores the preset.
- Open **Evidence** to see the source reports, both model plans, the intended preset plan and word decisions. A custom instruction has no supplied reference plan.
- **Cell grid** replays the final write to one source, person and field. Select a cell, then switch between the stored value and travelling pulse. Values show activation magnitude. They do not estimate answer confidence.
- **Save trace** downloads the settings, plans, word decisions, reports, answers and grid frames as JSON.

The lab supplies structured facts and registered names. The model predicts word roles. A fixed assembly rule processes the nested prefix links from the inside out, combines them with ordinary links and puts the target field last. The lab executes the plans and formats replies. The examples illustrate mechanisms and failure modes. Use the evaluation results for accuracy estimates.

## Build and test

From the Language NCA 1.3 experiment directory, run the following commands.

```sh
python -B viewer/pack.py
python -m pip install playwright
python -m playwright install chromium firefox webkit
python -B viewer/test_viewer.py --browser chromium
python -B viewer/test_viewer.py --browser firefox
python -B viewer/test_viewer.py --browser webkit
```

Use `--browser chrome` for installed Chrome or `--executable PATH` for a different Playwright browser executable. Add `--capture` to refresh the preview. The tests compare the packaged bytes with the sources and open both entry points with network requests blocked. They cover paired wording, read order, replay, edits, custom questions, grid playback and narrow layouts. Chrome also checks the downloaded trace.
