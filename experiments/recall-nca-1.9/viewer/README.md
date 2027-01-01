# Recall NCA 1.9 lab

Open [Recall NCA 1.9.html](Recall%20NCA%201.9.html) in a browser. The file includes the two language engines, memory models, weights, interface, fonts and licences. It runs offline. Edits stay in the tab unless you choose **Export setup** to save a local JSON file.

## Where did “likes blue” come from?

The [opening experiment](preview.png) starts with this sentence.

> Cato: Jules likes blue and so does Saskia, at least for the uniforms.

Select **Jules** and **Saskia** in turn. Both versions recover blue for Jules. For Saskia, 1.8 returns Unknown and 1.9 returns blue. The source clause supplies “likes blue”. The expansion assigns that wording to Saskia. **The qualifier matters.** The grid has a colour field but no field for uniforms. An answer of blue does not show that Saskia likes blue in general.

- **Inspect source** shows the clause that supplied the wording. **Inspect expansion** shows the clause generated for the second person. Trace the expansion back to the earlier report, even across speakers.
- **Compare readings** aligns both versions on the original turn. **All readings** includes rejected clauses, remarks and the question.
- **Fact map** shows the reports written by the selected turn. Follow a numbered link to ask about one field. The map can repeat a name when space is limited or several arrows end at the same person. **People & facts** shows all fields after the entire transcript and marks answers that differ from 1.8.
- **Ask the grid** runs both versions from the beginning of the same text. The cards in Expansion show what a turn meant at that point. The answers below them always reflect the entire conversation. Choose a speaker underneath the answers to inspect the report that survived.

## Experiments to try

| Example | What to check |
| --- | --- |
| Two speakers | Ana says Léa lives in Darwin. Tom says “So does Niko.” Select each name to see which speaker owns each report. |
| [Two facts at once](group.png) | Vera works as a baker and helps Rosa. Select **Job** and **Helps** to test each fact carried to Inez. Check the [four reports](map.png) in Fact map. |
| A later correction | Tom first places Niko in Darwin and then says Perth. Compare the earlier expansion with the current report. |
| Changing the original | Cato first assigns blue to Jules and Saskia, then changes Jules to green. Saskia keeps blue. Each report is a separate memory write. |
| Speaking for myself | “So am I” gives Marta’s job to Niko, the speaker. Try changing the speaker’s name and asking about the new name. |
| One phrase, two names | Inspect the names and fields that received a job and a city from the same wording. |
| Uncertain wording | A tentative claim should leave no confirmed fact to share. Try revising “might live” to “lives”. |
| Different accounts | Two speakers disagree about Niko. Add “Jin: I take that back.” to remove Jin’s report. |

**Edit text** supports up to 96 nonempty turns. Give each line a speaker name followed by a colon. The plus button appends a turn. Try changing the person, the shared wording or the speaker while leaving the question unchanged.

The language system combines rules and learned choices. Its context can reuse the latest accepted group of reports, up to six fields, across one intervening social remark. It can misidentify the intended person, drop a fact or share too much. An **Aside** has no confirmed write. **Skipped** means a reading was rejected. **Unknown** means no clear answer. **Conflict** signals competing evidence.

The grid supports 16 people and eight speakers. Each speaker has one report per person and field. The first three fields cover colour (red, blue, green, gold), home (Sydney, Perth, Hobart, Darwin) and job (baker, nurse, pilot, teacher). Trusts, helps and follows point to people.

### Reading the scores

Where available, the sharing score measures the model’s decision to reuse one predicate. It is a sigmoid score, so a value near one indicates a strong preference to share. It does not estimate the truth of a statement. The name binding score describes selection of a person, or the lower of the actor and target scores for a relationship.

**All scores** for a direct question shows the output across 28 possible values plus Unknown and Conflict. Incoming questions such as “Who helps Rosa?” check each person’s outgoing field for the target. More than one person can match. Those scores need not add up to one.

## Probe the memory

[Grid probe](grid.png) opens a temporary trial. Its 4 × 4 cells run from the input at top left to the readout at bottom right. For a direct question each tile shows the strongest signal in that field after editing and waiting. Asking then takes seven more ticks. The evidence list gives the surviving values by speaker at the readout.

1. Return to **Uniform colours**, ask about Saskia and open Grid probe. Choose **Readout only** with **Erase once** and no silent ticks. The readout starts at zero, then recovers about 79% of the original evidence while the question travels.
2. Choose **Hold at zero**. The readout cannot refill, so the answer becomes Unknown.
3. **Reset**, choose the input cell and set the wait to 20. Compare the signal at readout before asking with the weaker evidence after seven more ticks.

Each trial starts afresh. An edit affects all fields in the selected cells. It leaves the chat unchanged. For an incoming question, the grid shows matching signals after asking. Use a direct question to edit cells.

## Rebuild and test

Run these commands from the project directory after generating the [1.8 engine](../previous/viewer/engine.js) and [1.9 engine](engine.js).

~~~sh
python -B viewer/pack.py
python -X utf8 -B viewer/test_viewer.py --preview
python -X utf8 -B viewer/test_viewer.py --browser firefox
python -X utf8 -B viewer/test_viewer.py --browser webkit
~~~

The packer uses Python’s standard library and embeds the [local assets and licences](assets/). Testing requires Python Playwright and compatible browsers. Use `--executable` to specify a browser binary. Tests run at 1366, 820, 375 and 320 pixels offline. Chrome and Firefox exercise the unpacked index at 820 pixels and the standalone file at other widths. On Windows, WebKit loads the standalone file contents in memory to avoid restrictions on offline file navigation.

The JSON export contains the transcript, question, zero-based turn and clause indices and any active grid probe settings. Replay the text with `Recall19.run(setup.transcript, setup.question)` or `Recall18.run(setup.transcript, setup.question)`. To repeat an edited trial, pass `setup.probe` as the third argument to `Recall19.run`.
