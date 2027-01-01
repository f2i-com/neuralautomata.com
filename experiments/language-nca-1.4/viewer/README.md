# Language NCA 1.4 browser lab

[Open the offline lab](Language%20NCA%201.4.html) to compare three plans against the same reports. The HTML includes the trained weights, cellular update rule, fonts and licences. It runs locally on the CPU. You can also open [index.html](index.html) beside its scripts and assets.

![The learned reader follows a nested question and reaches Perth](preview.png)

## Which word comes first?

Choose **Nested** and a path length of three. “Find the person helped by the person trusted by Lance” names *helped* before *trusted*. Starting with the trust link reaches Alice, then Orla. Following the printed order reaches Dana, then Mara. Both paths have cities on file. This lets a mistaken plan return a plausible answer.

Select **Order**. The reader predicts a preference for every pair of operations, including the final city lookup. Select the first *trusted*, then the first *helped*, to compare the scores in both directions. The token numbers distinguish repeated words and count punctuation. Each comparison contributes one win. More wins place an operation earlier. The sum of scores and then the token position break ties. A circular triple means three pairwise preferences form a cycle. Scores are model outputs and have no calibration guarantee.

Choose **Sequential** to put the same operations in execution order. At six reads the longer presets extend the initial pair with three more relationships and a city. They do not require reversing the entire question.

## When should the model decline?

Keep the reports fixed and try these settings.

| Change | What to look for |
|---|---|
| **Past city** | The question asks where the person lived before moving. The 1.4 classifier declines before the first read. The earlier reader returns the current city. |
| **Past city → Try a date** | “What city was home to that person in 2012?” falls below the cutoff. The reader declines again. |
| **Try “Which”** | Changing just the first word to “Which” raises the score above the cutoff. The reader makes a mistake and accepts a current address as evidence about 2012. Use **Try “What”** to switch back. |
| **Why?** | The records contain no reason for living there. The support check declines the question. |
| **Nested → Remove link** | The question passes the support check, then a missing report stops the path at Unknown. |
| **Nested → Add conflict** | The question passes the support check, then two sources disagree. |

The support classifier sees the question. It cannot know whether a path exists or whether an answer is true. **No plan** means the reader could not construct a valid path of operations. The reader needs one registered starting name, a target and at most six operations.

## Inspect the evidence

* Select a reader, a numbered word or a graph node. **Replay reads** steps through the actual lookups. A gap or conflict can stop the trace before all planned reads run.
* The plan rows give exact-store answers. The 1.4 replay uses cellular memory. **Compare readers** also shows the 1.4 exact-store result, so you can separate planning errors from storage errors.
* The 1.3 comparison uses a programmed traversal of predicted word roles. **Literal** keeps the intermediate links in printed order and puts the target last. Both skip the new support check.
* Edit the city or reroute Lance to Dana. Different plans can now return the same answer. Compare the paths as well as their endpoints.
* **Edit question** accepts a custom request. Press Enter to run it, Shift+Enter for a line break or Escape to cancel. **Evidence** shows reports and word decisions. Only the supported presets have a supplied reference plan.
* **Cell grid** replays the final write to one source, person and field. Select a cell and switch between the stored value and the travelling pulse. Activation magnitude does not estimate confidence.
* **Save trace** downloads the selected settings, exact question, plans, scores, pairwise comparisons, reports, answers and grid frames as JSON. The exported comparisons use zero-based token indices. The interface numbers tokens from one.

The lab supplies structured reports and registered names. The learned components identify word roles, predict pairwise order and classify support. The interface implements sorting, validation, the score cutoff, memory execution and reply formatting. These demonstrations are selected examples. Use the study results to judge generalisation.

## Build and test

Run from the Language NCA 1.4 experiment directory.

~~~sh
python -B viewer/pack.py
python -m pip install playwright
python -m playwright install chromium firefox webkit
python -B viewer/test_viewer.py --browser chromium
python -B viewer/test_viewer.py --browser firefox
python -B viewer/test_viewer.py --browser webkit
~~~

Use `--browser chrome` for installed Chrome or `--executable PATH` for another Playwright browser executable. Add `--capture` to refresh the preview. The tests check the packed HTML against the sources and open both entry points with network access blocked. They cover voting, reordering, unsupported requests, the date counterexample, missing and conflicting facts, custom input, cell playback and narrow layouts. Chrome also verifies the exported trace. The Chromium and Chrome runs test all 96 combinations of supported presets and evidence settings.
