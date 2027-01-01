# Delayed clarification in the offline chat

Run from the experiment directory with [the Python dependencies](requirements.txt), the bundled weights and Node.js on your path.

~~~sh
python -B -X utf8 chat111.py
~~~

To keep approved changes, start with a new file in an existing directory outside the study. The same command reopens it.

~~~sh
python -B -X utf8 chat111.py --xdb ../study111.json
~~~

## Try a conversation

Enter one line at a time in a fresh session.

~~~text
Mia: /begin [2018]
Mia: Alice lives in Sydney.
Mia: Thanks for waiting.
Mia: Dana works as an artist.
/pending
Where does Alice live?
Mia: /later The city is right, but I am not sure about the job.
~~~

The first lookup should say Unknown. The chat should ask whether Dana works as an artist. Reply `unsure` to skip the job. Check the proposed change for Alice’s city and reply `approve`. Ask `Where does Alice live?` again to see Sydney. Ask `As of 2017, where does Alice live?` to see the earlier empty history.

To switch which fact is uncertain, start a fresh session, repeat the earlier turns, and try `Mia: /later The job is right, but I am not sure about the city.` Check the question carefully. The model can misunderstand phrasing or ask about the wrong fact.

## Control what reaches XDB

| Input | Effect |
| --- | --- |
| `Mia: /begin [2018]` | Open a pending conversation for Mia with one effective year. Omit the brackets and year for current-only changes. |
| `Mia: Alice lives in Sydney.` | Queue a statement. The speaker prefix is required on every queued turn. |
| `/pending` | Show the pending turns of all speakers. |
| `Mia: /cancel` | Discard only Mia’s pending conversation. |
| `Mia: /later …` | Supply a later qualification and begin review of Mia’s earlier claims. |
| `/help` or `/quit` | Show a reminder or exit, dropping unsaved turns. |

Use two to six clear facts from the same speaker, one per turn. Each should have an explicit person and value or a pair of people. Each person and field can be updated once in the conversation. You can include small talk without registered names or values. Allow up to twelve earlier turns and one follow-up, each at most 180 characters and 48 tokens. Put any doubt in the follow-up. Use it only to qualify prior facts. This mode does not support retractions.

The chat uses explicit commands to identify the speaker, year and role of a message. It uses the earlier writer to screen the initial claims. The new model decides which earlier facts a later qualification affects. It cannot verify the truth of a claim.

You can interleave speakers by opening a separate conversation with `Jin: /begin`. Replies and review apply to one speaker at a time. Questions ending in a question mark read only the approved history and leave pending turns in place.

1. Answer every clarification with `yes`, `no` or `unsure`. Only `yes` sends that claim to final review. Held claims stay out of review.
2. Check the original turns, source, year, field, direction and value. Enter `approve` or `skip` for each eligible change. Only explicit approvals are saved together at the end.
3. At any prompt, `cancel`, an empty reply or an unexpected answer discards that review, including earlier approvals. Once the review ends, the conversation closes. If the follow-up is rejected before review, check `/pending` and try again or cancel.

Pending turns live only in this process. The [XDB chat file](XDB.md) keeps the earlier `lnca-chat-1.8` wrapper and registry. Use fictional information. Each approved event preserves the full conversation for that speaker in plaintext, including skipped claims and small talk. Confirmed claims include their question and positive reply. Only approved actions change memory. Use a single writer per file. If the file changes during review, reopen it before trying again.

Use `--names Lance Alice Dana --sources Mia Jin` to choose a registry for a fresh session. Run `python -B -X utf8 tests/test_chat111.py -v` for offline checks with temporary files.
