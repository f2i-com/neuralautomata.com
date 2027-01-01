# Reviewed chat for Language NCA 1.10

Run from the experiment directory with [the Python dependencies](requirements.txt), the bundled weights and Node.js on the path. The chat runs offline.

```sh
python -B -X utf8 chat110.py
```

For a persistent chat, pick a file in an existing directory. Reopen it with the same command.

```sh
python -B -X utf8 chat110.py --xdb ../study110.json
```

## Try a report

Enter `Mia: [2008] Maybe Alice lives in Perth and Orla likes green.` on one line. If the writer asks whether Alice lives in Perth, answer `yes` only if you can confirm that claim. Then check each proposed action. Type `approve` to accept a change or `skip` to leave that particular fact alone.

To try a historical lookup, approve Alice's 2008 city and enter `Mia: [2015] Alice lives in Sydney.` Approve the 2015 update. Ask `As of 2012, where does Alice live?` and then `Where does Alice live?` The answers should be Perth and Sydney in a fresh chat.

## Review controls

| Writer decision | What happens |
| --- | --- |
| ASK | The chat asks about that claim. Only `yes` makes it eligible for review. Both `no` and `unsure` skip it. |
| REVIEW | The chat presents a proposed change for final approval. |
| HOLD | The chat gives a reason and skips that claim. |

The chat finishes all clarification questions before asking for any final approvals. Check the source, year, person, field, direction and value even when the writer sounds certain. It can misread the language. Every change, including a retraction, needs its own `approve`. Typing `yes` at final review cancels the report.

At any review prompt, `cancel`, an empty reply or an unexpected answer discards the entire pending report, including earlier approvals for that report. Use `skip` at final review to decline just one change. Replies expire after the report. Enter `/quit` to exit. Closing input during review also leaves pending changes unsaved.

## Reports and questions

Use one or two complete claims with registered names and explicit values. Write a source prefix such as `Jin:` or omit it to use the first source. A report can begin with `[YYYY]` after the optional source. Reports without a year affect the current snapshot and are excluded from dated lookups. Equal-year events replay in arrival order. Use a question mark and an as-of phrase for dated questions. The existing historical reader runs lookups without requesting a write.

Use `Jin: [2022] I retract that Alice lives in Perth.` as a separate report. Approving a retraction clears that source's field for the person at the effective time, even if its previous value differs from the wording. Earlier events and other sources remain in the ledger.

## Storage and checks

To choose a registry, start a fresh file with `--names Lance Alice Orla --sources Tess Max`. Reopening a saved chat restores its registry. Explicitly supplied names and sources must match it.

The first approved batch creates the file. Chat uses the same `lnca-chat-1.8` wrapper as the earlier chat, including its name registry and [SoftN XDB image](XDB.md). The service validates proposed actions and literal spans, appends to a private image, and reads back the complete event list. Chat rebuilds the timeline from that list and checks the saved wrapper before replacing the file. Use one writer per file. There is no file lock. If the file changes during review, reopen it and review the report again.

Use synthetic data. Each accepted event contains the full report in plaintext, including any neighbouring claim you skipped. Only the approved action changes memory. For a clarified fact, the evidence also includes its confirmation question and positive reply.

Run the offline integration checks with `python -B -X utf8 tests/test_clarify110.py -v`. They use temporary files.
