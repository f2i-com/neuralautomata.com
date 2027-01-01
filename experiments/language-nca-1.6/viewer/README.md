# Language NCA 1.6 browser lab

[Open the offline lab](Language%20NCA%201.6.html) in a current browser. The file contains the model weights, cellular update rule, scripts, fonts and licences. All predictions run locally on the CPU. Developers can open [index.html](index.html) alongside the individual scripts and assets.

![Language NCA 1.6 follows six reads to Perth on question 2012 while 1.5 declines it](preview.png)

## Is 2012 a question number or a year?

Choose **Year or ID** and three reads. Keep the source reports fixed and switch among these requests.

| Wording | Question | Expected behaviour |
|---|---|---|
| ID 2012 | Question number 2012. Find the person helped by the person trusted by Lance. Which city does that person live in? | Follow the current reports to Perth. |
| As of 2012 | Find the person helped by the person trusted by Lance. Which city does that person live in as of 2012? | Decline before reading. The reports contain no history. |
| Current | Find the person helped by the person trusted by Lance. Which city does that person live in? | Follow the same path as the numbered question. |

Lance trusts Alice. Alice helps Orla, who lives in Perth. Reading in printed order starts with whom Lance helps and leads to Sydney. Both routes have a city on file. The default six-read example extends each route by three people.

Select the highlighted number in the question to try **1987**, **2004**, **2012** or **2019**. This changes the year and ID together. In 1.6 the support classifier uses a shared representation for decimal numbers. Changing the digits alone should leave its score unchanged. The word model still sees the original digits. Switch to **Current** to remove the number completely.

**Compare wording** shows the selected preset’s questions with the same reports. Select a row to replay it. For a current question, a match requires the intended name and every planned field in order, even if a missing or conflicting report stops the reads. For a historical question, only a support score below the cutoff counts as a correct decline. A malformed plan alone earns no credit.

| Other presets | What changes | What to check |
|---|---|---|
| Paraphrases | The final sentence asks for a city directly, for a home address or beside someone’s name. | Does the model retain the final city lookup? |
| Mixed clauses | A pronoun replaces a name in the inner clause. | Do both versions start with trust, then help? |
| Past city | “Which city” changes to “What city” in a question about 2012. | Does the model decline both requests? |

The examples illustrate particular behaviours of the deployed checkpoints. They were selected during development. See the [research results](../README.md) for measurements on broader questions.

## Inspect one decision

* Choose **1.6**, **1.5** or **Literal**, then select a numbered word or a node. **Replay reads** follows that reader’s actual lookups. A missing fact or disagreement can stop execution before every planned step runs.
* **Order** shows the 1.6 votes. Select an operation to see the scores for reading it before each other operation. Its wins determine its rank. Ties use summed scores, then the token’s position. A circular triple means three preferences form a cycle. Token indices include punctuation.
* **Evidence** lists the reports, both plans and each model’s predicted word roles. Look for an open marker where the model detects a nested phrase. The two versions use the same trained comparator to order the detected operations.
* **Cell grid** replays the last write to one source, person and field. Choose a cell, tick and signal. The numbers are activation magnitudes. They do not estimate correctness.
* **Save trace** exports JSON with the selected view, options, question, model decisions, comparisons, reports, answers, grid frames and each wording’s reference, expected action and predictions. Token indices start at zero in the file and one in the interface.

The plan rows and the wording table use an exact store. The main 1.6 replay uses the cellular grid. **Compare readers** shows the two stores side by side for the same 1.6 plan. Literal takes the links detected by 1.6 in printed order and appends its target. It skips the support check. Both neural readers use learned pairwise comparisons and separate support classifiers. The lab ranks their votes, validates their plans, performs the reads and formats the replies.

## Change the evidence or write your own prompt

Change the city, reroute Lance, remove a middle link or add a conflicting report. The last two controls are mutually exclusive. Rerouting can lead two different plans to the same answer. Check the field sequences before comparing the cities. A support score describes the wording and should remain unchanged when the reports change.

Choose **Edit question** and use one registered starting name from the reports. Press Enter to run the edit, Shift+Enter to insert a line break or Escape to cancel. Custom questions have no supplied reference plan or wording comparison. Use the reset arrow beside the question to restore the selected preset.

## Build and test

Run from the Language NCA 1.6 experiment directory.

~~~sh
python -B viewer/pack.py
python -m pip install playwright
python -m playwright install chromium firefox webkit
python -B viewer/test_viewer.py --browser chromium
python -B viewer/test_viewer.py --browser firefox
python -B viewer/test_viewer.py --browser webkit
~~~

Use `--browser chrome` for an installed Chrome or `--executable PATH` for another Playwright browser executable. Add `--capture` to refresh the preview. Tests verify that the packed HTML matches the source files and open both entry points with web requests blocked. They cover all ten preset wordings at four depths, year and ID changes, role and vote inspection, custom questions, changes to reports, grid playback and narrow layouts. Chrome checks trace export. The Chromium and Chrome runs also exercise 480 combinations of preset, wording, depth and evidence at the default year. These include the direct question in two presets.
