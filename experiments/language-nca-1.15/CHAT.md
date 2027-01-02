# Chat with Language NCA 1.15

A speaker can put quotes around the words they want to change, quote someone else’s instruction, or ask a question and correct themselves in one message. This walkthrough compares those cases against the same saved city.

Run from the experiment directory with [the Python packages](requirements.txt) installed and Node.js on your path. Choose a new file in an existing folder for the walkthrough. Omit `--xdb` for a temporary session. The [revised 1.15 writer](revision/writer.py), cellular reader and [SoftN XDB](XDB.md) run locally.

~~~sh
python -B -X utf8 chat115.py --xdb ../study115.json
~~~

## Save Perth and compare the wording

Enter one line at a time. The first review should show Mia reporting in 2012 that Alice lives in Perth. Type `approve` only when the speaker, year and fact are correct.

~~~text
Mia: [2012] Alice lives in Perth.
Mia: /review
approve
~~~

Now try a quotation and a question.

~~~text
Mia: Jin said, "Replace Perth with Sydney."
Mia: Did I say Perth or Sydney?
/pending
~~~

The first message reports what Jin said. The second asks about earlier wording. Neither should open a draft. The reader can decline a question about wording because it answers questions about stored facts. To ask for the saved city, type `Where does Alice live?`.

Compare the quoted instruction with a direct correction that puts quotes around the individual values.

~~~text
Mia: [2018] Correction: Replace "Perth" with "Sydney".
Mia: /pending
Where does Alice live?
Mia: /cancel
~~~

The correction should propose **Perth → Sydney** against Mia’s XDB record #1. The answer remains Perth during review. The last command discards the draft.

## Ask a question and correct it in one turn

~~~text
Mia: [2018] Did I say Perth? Sorry, I meant Sydney.
Mia: /review
approve
As of 2017, where does Alice live?
Where does Alice live?
~~~

The full message should appear in the approval prompt. An approved correction appends record #2 with a reference to #1. The 2017 answer should be Perth and the current answer Sydney. Type `/quit`, reopen the same file with the original command and repeat the two questions to check persistence.

## Reverse the values

With Sydney now on file, try these lines.

~~~text
Choose Sydney and leave out Perth.
Choose Perth and leave out Sydney.
/review
skip
~~~

The first line asks for the existing city. The next line proposes **Sydney → Perth**. Choosing `skip` leaves Sydney on file. Check the previous record and proposed destination each time. A confident prediction can still point the wrong way. If the reference is ambiguous, restate the person, field and intended value.

## Drafts and saving

| Command | Effect |
| --- | --- |
| `/pending` | List all drafts. Use `Jin: /pending` for Jin alone. |
| `/review` | Review the first speaker’s draft. Use `Jin: /review` for Jin. |
| `/cancel` | Discard the first speaker’s draft. Use `Jin: /cancel` for Jin. |
| `/help` | Show a short example. |
| `/quit` | Exit and discard pending drafts. |

- Each speaker has a separate draft. The first speaker is Mia by default. A registered speaker prefix applies to one line. Use an explicit prefix if the message itself starts with a word and a colon. The chat can otherwise interpret that first word as an unknown speaker. Colons inside the message are retained.
- A draft accepts up to twelve turns and six claims. Each turn can contain up to 180 characters and 48 tokens. Enter one fact or correction per message. Use the [supported values](lnca/tokens.py) and registered names. To choose names, start a fresh chat with `--names Alice Ada Bea --sources Mia Jin`.
- A year such as `[2018]` on the first statement dates the entire draft. An undated event affects the current view only. A newer report can block a backdated edit. Use an as-of phrase for a historical question.
- Questions read approved history. An excluded message or question leaves the existing draft intact. A **Check only** prompt asks about a saved report. Any reply keeps that report unchanged. Give the new value in a separate correction to change it.
- Answer **ASK** prompts first. Only `yes` qualifies a tentative update for review. Each eligible write needs its own `approve` or `skip`. A **HOLD** cannot be approved. Entering `cancel`, an empty reply or an unexpected answer at a prompt discards the entire review, including earlier approvals in the draft.
- Use fictional data. Approved records contain supporting draft text in plaintext, which can include skipped details. Use one writer per file. If another session changes the file, reopen it before reviewing.

Run `python -B -X utf8 tests/test_chat115.py -v` for terminal tests using disposable files.

## Before approving a proposal

A review check can block instructions that look like retellings or point to conflicting values. It can also reject a real edit such as “Keep Perth? I meant Sydney.” Restate the complete fact if that happens. Hypotheticals can still reach confirmation. For example, “If Alice moved from Perth to Sydney, we'd need to update her address” can prompt a question even though no move was reported. Decline or skip the change to keep Perth.
