# Recall NCA 1.11 lab

Open [Recall NCA 1.11.html](Recall%20NCA%201.11.html) in a browser. The single file includes both language engines, the memory models, weights, fonts and licences. It runs offline. Edits stay in the tab unless you use **Export setup** to save a local JSON file.

## Who does Edda follow?

In the [opening example](preview.png), Uma supplies one fact and Nell says that two people share it.

> Uma: Rafi follows Anouk.  
> Nell: Rafi and Edda follow the same person.

Recall 1.10 answers **Unknown** for Edda. Recall 1.11 finds Anouk in Rafi’s Follows field. Nell’s comparison creates a separate report for Edda, also pointing to Anouk. The arrow between the cards shows which way the value travelled. Select each card to ask about that person. The report beneath the answer belongs to Uma for Rafi and Nell for Edda.

### Change the order

| In the first conversation | What to look for |
| --- | --- |
| **Rafi first** | The value travels from Rafi to Edda. |
| **Edda first** | The order of the two names in Nell’s statement stays the same. This time Edda supplies the value for Rafi. |
| **Link first** | [Neither person has an answer yet](waiting.png). Add a report from Uma using either button beneath the cards. Follow the [history from Waiting to Resolved](resolved.png). |
| **Disagree** | Rafi follows Anouk and Edda follows Zita. Each has a clear answer already. The link closes without changing either answer. |

**Link history** shows the comparison and the evidence available at each step. Select an evidence row to inspect its source clause. **Inspect link** shows the selected step in detail. The numbered history buttons return to earlier steps without changing the conversation.

**The answers always include all turns.** After adding a later fact, select **Waiting** again. The cards recover the earlier view with two unknowns. The answers below still include the new fact. An open link count beneath the transcript lists only comparisons that still need evidence at the end.

## Follow several relationships in one question

Choose **Try multi-hop** next to the conversation picker. The [opening question](hops.png) uses this transcript.

> Mia: Lance trusts Alice.  
> Mia: Alice trusts Vera.  
> Jin: Orla trusts whoever Alice trusts.

**Who does the person Lance trusts trust?** Recall 1.10 answers Alice. Recall 1.11 uses Alice as the next name and answers Vera.

| Read | Question | Result |
| --- | --- | --- |
| 1 | Who does Lance trust? | Alice supplies the name for read two. |
| 2 | Who does Alice trust? | Vera is the final answer. |

Select a read to inspect the speaker and original evidence. **Ask only this step** asks both versions that one question. **Return to multi-hop question** restores the full path. Select Jin’s turn to see how the model wrote a separate report for Orla. Neither read above needs that report.

**Inspect question** shows each version’s reading. Percentages apply to each individual step. The final value can still be wrong if an earlier read sent the question to the wrong person. **Last read scores** only shows the distribution for the last field the model reached.

- **Three verbs** changes the relationship at every read. Try `Lance → trusts → follows → helps?` or `Lance -> trusts -> follows -> helps?`.
- **A late link** asks `Lance → trusts → follows → lives?`. The second read uses the report for Edda that Nell’s comparison supplied when Uma spoke. The final field returns Anouk’s city. Only the final field can ask for a city, job or colour.
- **Six reads** goes from Lance to Anouk. Remove the final field and the answer becomes Rafi. The arrow syntax accepts two to six fields.
- **Missing fact** stops at Alice because her Follows field has no answer. Add “Mia: Alice follows Vera.” and the last read becomes possible.
- **Conflict** stops at the first read because two people could become the next subject. The model cannot choose either one from the evidence.

Select an individual read to compare **Grid output** with **Controller decision**. A network with 339 learned parameters chooses whether to continue, answer or stop. A separate evidence check can block a step. The grid score applies to the highest scoring value at that field. The controller score applies only to the proposed action. The executed action records what happened after validation.

Open [Grid probe](hop-probe.png) on the two-read question. Select **Readout only** and **Hold at zero**. Compare the two paths. The original reaches Vera, while the edited trial cannot recover Alice and stops early. For multi-hop questions the tiles show the field after the last attempted read in the edited trial. Each attempted read advances the grid seven ticks. For a single direct question the tiles show the field before the question travels. The evidence bars always show what reached the readout after asking. The field changes below the path compare the full memory.

Try **Reset** and erase the leftmost cell in the third row just once. The grid still favours Alice, and the controller proposes continuing. The evidence check rejects the damaged read. The single direct question “Who does Lance trust?” can still return Alice under the same edit because it uses the ordinary grid reader without the path controller. This is why the lab shows the raw value and the executed action separately.

## More experiments

| Conversation | What to try |
| --- | --- |
| Evidence arrives later | Choose **Fact map** on turn two. Uma’s statement supplies one report and completes Nell’s earlier comparison. |
| Reported speech | Compare “Maybe Rafi follows Anouk” and “I heard Rafi follows Anouk”. Only the latter counts as Uma’s report in this experiment. |
| A disputed report | Uma and Kai disagree about Rafi while Edda has no report. The link stays open. Add “Kai: Actually, Rafi follows Anouk.” with the plus button. |
| [A dispute clears](dispute.png) | Look at the conflict on turn three and the agreement after Kai’s correction. Select **Link history** to inspect all the evidence. |
| Both already agree | The comparison needs no new report. Select each name to see which speaker supplied its original value. |
| A withdrawn link | Nell takes back the comparison before Uma’s report arrives. Rafi now has an answer and Edda still has none. |
| A later correction | Uma changes Rafi’s answer to Zita after the link resolves. Edda keeps Anouk. Once the value has been copied, the two reports are independent. |
| A city in common, A shared job, A favourite colour | Compare which person supplies the value and when it becomes available. |
| The same confidant | Try replacing “My notes say” with “Maybe” and check whether there is enough evidence. |
| Two kinds of link | Inspect Orla’s report, then follow Edda’s evidence back through a one-way lookup to Rafi. |
| One-way with no evidence | A named one-way comparison needs a clear answer at the time it is made. Later information leaves that comparison unresolved. |

**Edit text** accepts up to 96 nonempty turns. Start each line with a speaker name followed by a colon. **Compare readings** aligns the two versions on one turn, and **All readings** includes skipped lines and the question. **People & facts** shows the six fields for each person after all turns and highlights changes from 1.10.

### Complete two links with one new fact

Try these two lines in the editor.

> Nell: Rafi and Edda follow the same person.  
> Kai: Edda and Mei follow the same person.

Select **2 open links** to inspect both comparisons. Add “Uma: Rafi follows Anouk.” with the plus button. On turn three select **Edda & Mei**, then **Mei** to ask who she follows. Open **Link history** and choose Nell’s evidence, then Uma’s. The value travelled from Rafi to Edda and then to Mei.

## Scope and scores

This experiment combines language rules, learned choices and a memory grid. A phrase can still be misread, a qualifying detail lost or a relationship assigned to the wrong person. A resolved link tells you the model found a value to copy. Check the original statement and its evidence before relying on it.

The grid supports 16 people and eight speakers. A speaker has one report per person and field. The fixed choices are red, blue, green and gold for colour, Sydney, Perth, Hobart and Darwin for location, and baker, nurse, pilot and teacher for work. Trust, help and following point to people.

**Skipped** signals an unaccepted reading, **Unknown** no clear answer and **Conflict** competing evidence. A conflict on the link can mean the two people have different, individually clear answers. Inspect each person separately to distinguish that case from several sources disagreeing about one person.

**All scores** for a direct question displays 28 possible values plus Unknown and Conflict. Incoming questions such as “Who follows Anouk?” check each person’s outgoing relationship. Several people can match and their scores need not sum to one. Name selection and shared wording may carry their own scores. None of these scores establishes that the statement is true.

## Probe the memory

[Grid probe](grid.png) starts a fresh trial from the transcript. For a direct question each tile shows the strongest signal for the selected field after editing and waiting. The question then travels from the upper left input to the lower right readout over seven ticks. The evidence list shows the surviving values by speaker.

1. Return to **The same person** with **Rafi first** selected. Open Grid probe and select **Readout only** with **Erase once** and no silent ticks. The readout starts at zero, then recovers about 79% of the original evidence as the question travels.
2. Switch to **Hold at zero**. The readout can no longer refill, and the answer becomes Unknown.
3. Select **Reset**, erase the input cell and wait 20 ticks. Compare the readout just before the question with the evidence after seven more ticks.

An edit affects all fields in the selected cells. The conversation is unchanged. Incoming questions show matching signals after asking. Use a direct question for a temporary edit.

## Rebuild and test

Run these commands from the project directory after generating the [1.10 engine](../previous/viewer/engine.js) and [1.11 engine](engine.js).

~~~sh
python -B viewer/pack.py
python -X utf8 -B viewer/test_viewer.py --preview
python -X utf8 -B viewer/test_viewer.py --browser firefox
python -X utf8 -B viewer/test_viewer.py --browser webkit
~~~

The packer uses Python’s standard library and embeds the [local assets and licences](assets/). Testing requires Python Playwright and compatible browsers. Use `--executable` to specify a browser binary. Tests run at 1366, 820, 375 and 320 pixels offline. Chrome and Firefox exercise the unpacked index at 820 pixels and the standalone file at other widths. On Windows, WebKit loads the standalone file contents in memory to avoid restrictions on offline file navigation.

The JSON export contains the transcript, question, zero-based turn and clause indices and any active grid probe settings. Replay the text with `Recall111.run(setup.transcript, setup.question)` or `Recall110.run(setup.transcript, setup.question)`. To repeat an edited trial, pass `setup.probe` as the third argument to `Recall111.run`.
