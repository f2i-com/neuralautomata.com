# Recall NCA 1.8 lab

Open [Recall NCA 1.8.html](Recall%20NCA%201.8.html) in a browser. The standalone file includes both language systems, their model weights and the interface. It works offline. Nothing is sent to a server. **Export setup** saves a JSON copy of your current experiment. Reloading clears edits.

## Trace one sentence

Start with Nadiya’s report, “Baran lives in Hobart, where he works as a baker.” The [opening map](preview.png) links Baran to two values. Select **lives in** to ask about his home, then **works as** to ask about his job. Recall 1.7 returns Unknown for both fields. Recall 1.8 returns Hobart and baker.

The map shows how 1.8 read the selected turn. Every numbered link represents a report. Follow the arrow from the person to the person or value on the receiving end. Numbers refer to expanded clause order. On a narrow screen or in a graph with repeated targets or cycles, the lab can repeat a name across separate rows for clarity.

- **Inspect clause** shows the original turn, expanded clause, speaker, person, field and value. Switch numbers to examine other clauses in the turn. If present, the name binding score is the model’s probability for the chosen person. For two-person relationships it is the lower of the actor and target selection probabilities.
- **Compare readings** aligns the two versions on the same original turn, even if they produced different numbers of clauses. **All readings** includes the question. It also exposes skipped clauses and remarks that did not write facts.
- **Ask the grid** replays the whole conversation separately for each version. Selecting an older turn still answers from the final state. Choose a speaker beneath the answers to inspect the current report’s origin. **People & facts** lists all six fields per person and highlights differences from 1.7.

## Try the other examples

| Example | What to look for |
| --- | --- |
| Following the follower | “Eoin is followed by Cécile, with Akio following her.” Follow Akio → Cécile → Eoin. Ask who follows Cécile, then who Cécile follows. |
| [Three linked facts](linked.png) | Amara lives in Perth and helps Niko. Niko trusts Lúcia. Check which person each relative clause describes. |
| From work to colour | Joël’s job and whom he follows belong to Joël. The colour belongs to Inès. |
| Updating two fields | Inspect Mika’s first report, then ask where Rosa lives and who she helps. The later turn updates both fields. |
| Conflicting reports | Nadiya reports one job and Jin reports another. Add “Jin: I take that back.” and ask about the job again. |
| A tentative report | A condition should leave an unconfirmed relationship unknown. |

**Edit text** accepts up to 96 nonempty turns. Use a single speaker name and colon at the start of each line. The plus button adds one turn. The grid has slots for 16 people and eight speakers. Each speaker can hold one report per person and field. The closed fields are colour (red, blue, green, gold), home (Sydney, Perth, Hobart, Darwin) and job (baker, nurse, pilot, teacher). Trusts, helps and follows point to other people.

The system covers a limited set of constructions. Pronouns, name binding and clause boundaries can still go wrong. **Unknown** means no clear answer. **Conflict** indicates competing evidence. **Skipped** means a reading was rejected. An **Aside** carries no confirmed report. Graph links depict individual reports. Two hops do not imply an additional direct relationship.

**All scores** for a direct question shows probabilities across 28 possible values plus Unknown and Conflict. Incoming questions instead check each person’s outgoing relationship for the requested target. More than one person can match. The individual scores need not sum to one. These are model outputs. Neither the answer nor the name binding score guarantees a correct reading.

## Probe the 4 × 4 grid

The [Grid probe](grid.png) opens a temporary branch of the current conversation. The upper-left cell receives messages. The bottom-right cell supplies the answer. For direct questions, each cell shows the largest stored contribution for that field after editing and waiting. The question then takes seven more ticks. The readout lists the strongest surviving value per speaker.

1. Start with the opening question about Baran’s job. Choose **Readout only** and **Erase once**, with no silent ticks. The readout starts at zero and regains about 79% of the original evidence during the query. It can still answer baker.
2. Choose **Hold at zero**. The readout cannot refill. Its answer becomes Unknown. The changed fields list shows the impact across the whole grid.
3. **Reset**, then choose the input cell and advance the wait to 20. The one-time loss at the input travels downstream. Observe the cell values before the question and the evidence seven ticks later.

Each trial starts over from the original reports. An edit affects all fields in the selected cells, leaving the conversation untouched. For an incoming question the lab shows matching signals after the query, with editing disabled. Use a direct question to edit the grid.

## Rebuild and test

Run these commands in the project root once the [baseline](../baseline/viewer/engine.js) and [1.8 engine](engine.js) have been generated.

~~~sh
python -B viewer/pack.py
python -X utf8 -B viewer/test_viewer.py --preview
python -X utf8 -B viewer/test_viewer.py --browser firefox
python -X utf8 -B viewer/test_viewer.py --browser webkit
~~~

The packer uses Python’s standard library. It embeds the scripts, styles and [local assets and licences](assets/). Testing requires Python Playwright and compatible browsers. Use `--executable` to supply a specific browser binary. The suite checks 1366, 820, 375 and 320 pixel widths offline. Chrome and Firefox open the unpacked index at 820 pixels and the standalone file otherwise. Windows WebKit uses the standalone contents in memory to avoid restrictions on offline file navigation.

Exported setups contain `transcript`, `question`, zero-based `turn` and `clause`, and optional `probe` settings. Replay the text with `Recall18.run(setup.transcript, setup.question)` or `Recall17.run(setup.transcript, setup.question)`. To repeat an edited trial, pass `setup.probe` as the third argument to `Recall18.run`.
