# Recall NCA 1.10 lab

Open [Recall NCA 1.10.html](Recall%20NCA%201.10.html) in a browser. Both language engines, the memory models, their weights, fonts and licences are embedded. The lab runs offline. Edits stay in the tab unless you choose **Export setup** to save a local JSON file.

## Who does Orla follow?

The [opening conversation](preview.png) gives Mara two different relationships.

> Gwen: Mara trusts Ivo and follows Zita.  
> Sanjay: Orla follows the same person as Mara.

Recall 1.9 answers **Mara**. Recall 1.10 uses Mara as the reference, looks up her **Follows** field and finds **Zita**. Sanjay now has a separate report that Orla follows Zita.

Try the three verbs under **Change Sanjay’s comparison**. They rewrite the second turn and the question together. With **Trusts**, Gwen’s other report supplies Ivo. With **Helps**, Gwen has supplied no answer. In that case 1.10 adds no report for Orla.

- Select **Mara** or **Orla** in the lookup to ask both versions about that person. Select the field or value to see the evidence available when Sanjay spoke. Choose a speaker under **Evidence** to inspect the original clause.
- **Inspect comparison** shows the input, the resolved statement if there is one and the speaker who made it. **Compare readings** shows what each version took from the turn. **All readings** includes the question and any skipped lines.
- **Fact map** draws the confirmed reports in the selected turn. Select an arrow to ask about the field. **People & facts** shows the six fields for each registered person after the conversation. Shading marks answers that differ from 1.9.
- Answers and the speaker reports beneath them reflect **all turns**. The lookup above them reflects the selected turn. Choose a speaker below an answer to inspect the surviving report.

## Experiments to try

| Conversation | What to check |
| --- | --- |
| Two different fields | “Orla trusts whoever Mara follows.” Select Mara, then Orla. The first question asks about following, the second about trust. |
| A city in common | Ana places Léa in Darwin. A remark about Kai comes before Tom’s comparison. The name Léa tells the model which city to use. |
| The same job | Inspect Léa’s job and city. Ask where Niko lives to check if the comparison transferred extra information. |
| A shared colour | Replace Léa with Zara in the last turn and ask about Niko again. |
| [A chain of comparisons](chain.png) | Select Sanjay under Evidence, then select Gwen. Check how Téo’s answer came through Orla from Mara. |
| A later correction | Gwen changes Mara’s report to Ivo after Sanjay’s comparison. Select Mara and Orla in turn. Orla keeps Zita. |
| [Conflicting sources](conflict.png) | Gwen and Ana disagree about Mara. Mara’s answer is Conflict. Orla’s answer is Unknown because no new report was written. |
| Missing field | Change Gwen’s verb from “trusts” to “follows” to supply the missing information. |
| Preserve an earlier report | A blocked comparison leaves Sanjay’s earlier report for Orla intact. Select Sanjay below the answers to confirm the turn number. |
| From comparison to echo | “So does Téo” reuses the report created by Sanjay’s comparison. Use **Inspect source** to trace it back. |
| Shared wording | The model keeps Saskia’s colour but loses the qualifier “for the uniforms”. A colour answer can overstate the original claim. |
| Three linked facts | Select each arrow in the map to ask about one clause. |

Use **Edit text** to change up to 96 nonempty turns, each beginning with a speaker name and a colon. The plus button appends a turn. To return to a preset after editing, select it again.

## Scope and scores

The language system combines rules and learned choices. It can choose the wrong person, miss an implied fact or write too much. A blocked comparison leaves the existing reports in place. **Skipped** signals a rejected reading, **Unknown** no clear answer and **Conflict** competing evidence.

The grid supports 16 people and eight speakers. A speaker holds one report per person and field. The fixed choices are red, blue, green and gold for colour, Sydney, Perth, Hobart and Darwin for location, and baker, nurse, pilot and teacher for work. Trust, help and following point to people.

**All scores** for a direct question displays 28 possible values plus Unknown and Conflict. An incoming question such as “Who follows Zita?” checks the outgoing fields of all registered people. Several can match and their scores need not sum to one. The name binding and sharing scores, when shown, measure separate decisions about choosing names and carrying wording over. None of these scores guarantees a correct reading.

## Probe the memory

[Grid probe](grid.png) starts a fresh trial from the transcript. For a direct question each tile shows the strongest signal for the selected field after editing and waiting. The question then travels from the upper left input to the lower right readout over seven ticks. The evidence list shows the surviving values by speaker.

1. Return to **The same person** with **Follows** selected. Open Grid probe and select **Readout only** with **Erase once** and no silent ticks. The readout starts at zero, then recovers about 79% of the original evidence as the question travels.
2. Switch to **Hold at zero**. The readout can no longer refill, and the answer becomes Unknown.
3. Select **Reset**, erase the input cell and wait 20 ticks. Compare the readout just before the question with the evidence after seven more ticks.

An edit affects all fields in the selected cells. The conversation is unchanged. Incoming questions show matching signals after asking. Use a direct question for a temporary edit.

## Rebuild and test

Run these commands from the project directory after generating the [1.9 engine](../previous/viewer/engine.js) and [1.10 engine](engine.js).

~~~sh
python -B viewer/pack.py
python -X utf8 -B viewer/test_viewer.py --preview
python -X utf8 -B viewer/test_viewer.py --browser firefox
python -X utf8 -B viewer/test_viewer.py --browser webkit
~~~

The packer uses Python’s standard library and embeds the [local assets and licences](assets/). Testing requires Python Playwright and compatible browsers. Use `--executable` to specify a browser binary. Tests run at 1366, 820, 375 and 320 pixels offline. Chrome and Firefox exercise the unpacked index at 820 pixels and the standalone file at other widths. On Windows, WebKit loads the standalone file contents in memory to avoid restrictions on offline file navigation.

The JSON export contains the transcript, question, zero-based turn and clause indices and any active grid probe settings. Replay the text with `Recall110.run(setup.transcript, setup.question)` or `Recall19.run(setup.transcript, setup.question)`. To repeat an edited trial, pass `setup.probe` as the third argument to `Recall110.run`.
