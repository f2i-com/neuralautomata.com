# Recall NCA 1.3 · Memory and corrections

[Open the standalone lab](Recall%20NCA%201.3.html) · [Preview](preview.png) · [Study](../README.md)

Open the HTML directly in a browser. Two trained checkpoints, their inference code, fonts and controls are embedded. The lab needs no server or network. It handles one to 48 statements, up to 16 people and a wait of zero to 64 ticks.

## Try a correction

1. In **One correction**, Will likes red. Bill likes blue. Maya likes gold. Will then likes green. **Before** and **Now** show the model’s final answers to the two versions. Ask about Bill to see whether Will’s change affected his colour.
2. Select **Clear processing**. The wait increases to at least six ticks so the last statement has time to reach the reader. At six ticks, the Standard checkpoint answers Will’s question with the earlier red. Keep this test selected and switch to **Reset-trained**. Its answer is green.
3. Use **Check everyone** to ask about each person. Every question runs against a fresh copy of the same history. Before uses the prefix ending just before that person’s most recent statement. Now uses all statements. The same delay and intervention apply to both. A dash means the person had no earlier statement.
4. Try **48 facts**, then edit the sequence with the menus or **Edit text**. Each statement follows the pattern “Maya likes gold.” Names and colours are fixed. The text editor accepts full stops and line breaks, ignores letter case and rejects sentences outside this vocabulary. **Add fact** appends a possible correction for the current person.
5. Select a fact number, scrub the time bar or step through **Replay**. A coloured segment spans the three ticks of each fact. Grey marks a wait, black the two-word question and pale blue the seven quiet ticks before scoring. The model’s estimate, bars and grids follow the selected tick. The correction comparison always uses final answers.

## Reading the displays

Blue is the Euclidean norm of the 16-component processing vector in a cell. Teal is its memory matrix’s Frobenius norm m scaled to m / (1 + m). Both legends are fixed. Similar shades can represent very different contents. Select a cell to inspect its two magnitudes. Corner marks indicate input and reader. The query needs six hops from the input to reach the reader.

**Cut messages** disconnects the grid throughout the run. All four probabilities tie at 25%. The first index wins the tie under the same scoring convention as the study. **Clear processing** removes processing vectors and travelling messages immediately before the question. **Erase all state** also clears memory. The first question token is then injected on the very same tick, so the displayed grid need not appear blank after an erase. The two models have different weights and share these test controls.

The expected answer is calculated independently from the latest statement about each person. No expected colour is sent to the model. Browser predictions come from 1.3 seed-1 checkpoints. These examples and the per-person check are interactive demonstrations, separate from the full benchmark.

## Rebuild and check

From the 1.3 directory, after generating `viewer/engine.js`, run

~~~powershell
python -B viewer/pack.py
python -X utf8 -B viewer/test_viewer.py
~~~

The packer uses the Python standard library. Tests use Python Playwright with installed Chrome. They cover desktop and touch layouts, both checkpoints, the 217-tick maximum sequence, all intervention modes, text validation, edits, editing limits and playback. They compare each displayed cell and probability with the inference engine at selected ticks. The [Neural Automata mark and font licences](assets/) are bundled in the offline file.
