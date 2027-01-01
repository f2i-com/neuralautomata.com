# Language NCA 1.5 browser lab

[Open the offline lab](Language%20NCA%201.5.html) in a current browser. The file contains the model weights, cellular update rule, scripts, fonts and licences. All predictions run locally on the CPU. Developers can open [index.html](index.html) alongside the individual scripts and assets.

![The pronoun example reaches Perth in 1.5 and Sydney in 1.4](preview.png)

## Keep the facts fixed and change the question

Choose **Mixed clauses** and three reads. Switch between **Pronoun** and **Name**.

> Start with Lance. Find the person helped by the one he trusts. Where does that person live?

> Find the person helped by the one Lance trusts. Where does that person live?

Lance trusts Alice. Alice helps Orla. Looking up whom Lance helps first takes the reader to Dana and then Mara on a different route. Both routes have a city on file, so a mistake can give a plausible answer. The default six-read example extends each route by three more people.

**Compare wording** shows both questions with the same reports. Select a row to try it in the main lab. The two supported presets score the complete intended plan, including the starting person and all fields in order. A correct plan can still encounter missing or conflicting evidence. The other two presets count support scores below the respective classifiers’ cutoffs. A failure to form a plan alone earns no credit for recognising an unsupported question.

| Preset | What changes | What to check |
|---|---|---|
| Mixed clauses | A pronoun replaces a name in the inner clause. | Both versions should start with trust, then help. |
| Sequential | The opening two instructions switch between active and passive voice. | The order of the operations stays the same. |
| Past city | “Which city” changes to “What city” in the same question about 2012. | The records have no dates. Both requests should be declined. |
| Reasons | Two formulations ask why a person lives in their current city. | A city report provides no explanation. Both requests should be declined. |

The examples illustrate particular behaviours of the deployed checkpoints. They were selected during development. See the [research results](../README.md) for measurements on broader questions.

## Inspect one decision

* Choose **1.5**, **1.4** or **Literal**, then select a numbered word or a node. **Replay reads** follows that reader’s actual lookups. A missing fact or disagreement can stop execution before every planned step runs.
* **Order** shows the 1.5 votes. Select an operation to see the scores for reading it before each other operation. Its wins determine its rank. Ties use summed scores, then the token’s position. A circular triple means three preferences form a cycle. Token indices include punctuation.
* **Evidence** lists the reports, both plans and each model’s predicted word roles. In the pronoun example, compare how the two decoders label “one”. An open marker signals a nested phrase. These markers help the comparator decide which link to use first. The new word model uses a context of four surrounding tokens on each side, up from two. Both versions use the same trained comparator.
* **Cell grid** replays the last write to one source, person and field. Choose a cell, tick and signal. The numbers are activation magnitudes. They do not estimate correctness.
* **Save trace** exports JSON with the selected view, options, question, model decisions, comparisons, reports, answers, grid frames and both wording summaries. Comparison indices start at zero in the file and one in the interface.

The plan rows and the wording table use an exact store. The main 1.5 replay uses the cellular grid. **Compare readers** shows the two stores side by side for the same 1.5 plan. Literal takes the links detected by 1.5 in printed order and appends its target. It skips the support check. Both neural readers use learned pairwise comparisons and separate support classifiers. The lab ranks their votes, validates their plans, performs the reads and formats the replies.

## Change the evidence or write your own prompt

Change the city, reroute Lance, remove a middle link or add a conflicting report. The last two controls are mutually exclusive. Rerouting can lead two different plans to the same answer. Check the field sequences before comparing the cities. A support score describes the wording and should remain unchanged when the reports change.

Choose **Edit question** and use one registered starting name from the reports. Press Enter to run the edit, Shift+Enter to insert a line break or Escape to cancel. Custom questions have no supplied reference plan or paired wording. Use the reset arrow beside the question to restore the selected preset.

## Build and test

Run from the Language NCA 1.5 experiment directory.

~~~sh
python -B viewer/pack.py
python -m pip install playwright
python -m playwright install chromium firefox webkit
python -B viewer/test_viewer.py --browser chromium
python -B viewer/test_viewer.py --browser firefox
python -B viewer/test_viewer.py --browser webkit
~~~

Use `--browser chrome` for an installed Chrome or `--executable PATH` for another Playwright browser executable. Add `--capture` to refresh the preview. Tests verify that the packed HTML matches the source files and open both entry points with web requests blocked. They cover both wordings at all four depths, role and vote inspection, custom questions, changes to reports, grid playback and narrow layouts. Chrome checks trace export. The Chromium and Chrome runs also exercise 384 combinations of preset, wording, depth and evidence.
