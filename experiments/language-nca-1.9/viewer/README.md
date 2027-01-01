# Language NCA 1.9 browser lab

Open [Language NCA 1.9](Language%20NCA%201.9.html) in a current browser. The single file contains the models, cellular rule, SoftN XDB service, fonts and licences. Inference and storage run locally. The [development page](index.html) needs its neighbouring files.

![The speaker qualifies Alice’s city. The writer declines the report and the two-step question still returns Perth.](preview.png)

## Is the speaker unsure of the city or just the street?

The lab starts with three example reports from Mia in 2012. Alice lives in Perth, Dana lives in Darwin and Lance trusts Alice. The writer decodes these examples and XDB records them in this tab. The question “Where does the person Lance trusts live?” follows two links to **Perth**.

1. Start with **City in doubt**. For “Alice lives in Sydney, as far as I know,” the earlier writer proposed Sydney. Check whether 1.9 declines the report. The XDB log should still have three records.
2. Select **Street in doubt**. The speaker has forgotten the street and asserts the city. Compare the four scores and check the highlighted detail. Choose **Review write** to check Mia’s 2018 report and the value it would replace. **Cancel** leaves the log unchanged. Review again and select **Write to XDB**. The answer becomes **Sydney**.
3. Compare **Official record** and **Weak source**. Both examples refer to Sydney. Only the source wording changes. Leave both unwritten. The model can read clues about evidence. It cannot check the record or the source’s reliability.
4. Select **More examples → Passive voice**. In “Dana is trusted by Lance,” Lance is the person doing the trusting. Use **Swap names** to reverse the roles, then swap back. Review and write the 2022 report. The answer becomes **Darwin**.
5. Try **Occupation**. Review the proposed job for Alice and save it. Ask “What is Alice’s job?” Return to the example question using **Latest**.

These examples were selected during development. They illustrate individual decisions. They cannot measure performance on unfamiliar prompts.

## Read the scores

The four bars describe how the writer interprets the sentence. The highest score is highlighted. Each score is rounded separately. A high score is no guarantee of accuracy.

| Label | What the model infers |
|---|---|
| Clear fact | The speaker asserts the main fact directly. |
| Side detail | The uncertainty concerns another detail. |
| Claim in doubt | The speaker qualifies the fact itself. |
| Weak source | The report depends on unreliable or secondhand evidence. |

The assertion score combines the first two categories. The structural check can block questions or quoted speech. The writer learns which reported facts sound uncertain. **Inspect decoder output** shows the exact scores, thresholds, proposed operation and evidence offsets. Offsets count Unicode code points starting at zero and exclude the end position. The grid reads only accepted records from XDB. The comparison with 1.8 cannot change memory.

## Check what the speaker doubts

When the 1.9 writer proposes a change marked **Side detail**, a separate model looks for the words naming that detail. The lab displays its selection in purple, both beside the proposed fact and in the review window. Confirm that those words carry the uncertainty and that the main fact is definite.

Choose **More examples → Blocked write** for a case selected after the main test. The writer interprets “I have a vague idea the runaway favourite among colours for Alice is red” as uncertainty about a side detail. The extra check cannot find that detail and **Write blocked** appears. The 1.9 prediction stays visible for comparison. The lab disables **Review write**, so the proposal cannot enter XDB. Reword it only if you know which part of the claim is certain. The highlighted words can also be wrong. The check cannot verify a source or establish truth.

We developed and evaluated this check separately after the main 1.9 test. **Inspect decoder output** distinguishes the original decision from the extra check and shows its score and selected span. A score of zero with `required` set to false means that the check did not run.

## Ask about another date

After the city and trust edits, the example question returns Perth in **2017**, Sydney in **2019** and Darwin in **2023**. The date buttons restore the example question. To ask your own question, edit the text and press Enter. Try “Who does Lance trust as of 2019?” The inherited 1.7 reader determines the date and the fields to read.

Open **XDB log** to inspect each sentence, reporter, effective year and operation. Sequence numbers reflect arrival order. Replay sorts by effective year, then sequence number. For a given reporter, person and field, the last eligible report wins.

- Change the reporter and submit a different city for Dana. Conflicting sources produce **Conflict** and missing facts produce **Unknown**.
- **Retraction** proposes clearing Mia’s trust field for Lance, regardless of its previous value. Earlier reports stay in the log and can still answer questions about earlier years.
- Choose a record number to replay its signal on the four-by-four **Cell grid**. Select a cell to follow its strongest channel over seven ticks. Switch between the travelling pulse and the value retained in that cell.

## Try your own wording

Use **Names & values** to see the 12 registered people and the supported attributes. Trusts, helps and follows link two different people. For relationships the model predicts which name goes first. For city, job and colour the argument types fix the order.

Enter a single short claim and supply the reporter and year with the controls. Each preset restores its own reporter and year. The model can decline a report even when it identifies a possible person and value. Review the original sentence, date, source and proposed operation before saving. Use fictional examples.

The XDB image lives in tab memory. **Clear memory** starts empty, **Reset lab** restores the three starter reports and reloading discards changes. **Inspect XDB image** shows the image. **Export XDB** downloads it as JSON including the original text of accepted reports. The Python adapter in [xdb18.py](../xdb18.py) can reopen it with `apply_file(path)`.

## Build and test

Run these commands from the experiment directory.

~~~sh
python -B viewer/pack.py
python -m pip install playwright
python -m playwright install chromium firefox webkit
python -B viewer/test_viewer.py --browser chromium --capture
python -B viewer/test_viewer.py --browser firefox
python -B viewer/test_viewer.py --browser webkit
~~~

The tests check the packed HTML against its sources and run both entry points with web requests blocked. They cover name swaps, uncertainty, source comparisons, evidence checks, review and cancellation, revisions, disagreement, retraction, history, playback, XDB reopening, reset and narrow screens. Chromium also checks the downloaded image. Use `--browser chrome` for installed Chrome or `--executable PATH` to select a specific executable. The optional `--capture` refreshes the preview.
