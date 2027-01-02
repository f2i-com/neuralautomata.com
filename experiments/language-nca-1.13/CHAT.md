# Chat with Language NCA 1.13

Use this chat to enter facts, check a speaker’s earlier reports and correct saved values. Run the command below from the experiment directory with [the Python packages](requirements.txt) installed and Node.js on your path. The models and [SoftN XDB](XDB.md) run locally.

~~~sh
python -B -X utf8 chat113.py --xdb ../study113.json
~~~

Choose a new file in an existing directory for the walkthrough. Omit `--xdb` for an in-memory conversation. The default speakers are Mia and Jin. The first speaker, Mia, owns any line without a speaker prefix.

## Save a fact and check it

Enter these lines one at a time. Type `approve` only when the review shows Mia, 2012, Alice and Perth.

~~~text
Mia: [2012] Alice lives in Perth.
Mia: /review
approve
~~~

If using a file, you can enter `/quit` and run the same command to reopen the saved conversation. Try two follow-ups.

~~~text
Mia: I am unsure about where I parked.
Mia: /pending
Mia: I am unsure about where Alice lives.
Mia: /review
no
~~~

The parking remark should leave the draft empty. The doubt about Alice should produce a **Check only** prompt for XDB #1 from 2012. Any of `yes`, `no` or `unsure` leaves Perth in place. A `no` invites you to give a correction. A check never appends a record.

## Correct the city

~~~text
Mia: [2018] Correction, Alice lives in Sydney, not Perth.
Where does Alice live?
Mia: /review
approve
As of 2017, where does Alice live?
Where does Alice live?
~~~

The draft should show **Perth → Sydney** beside XDB #1 and 2012. The question before review should still return Perth. Check the old record, new value, speaker and effective year before approving. Approval appends XDB #2 with a reference to #1. The 2017 answer should be Perth and the current answer Sydney.

For a fresh run with only the Perth report saved, try one of these alternatives in place of the first correction.

- `Mia: [2018] Actually, Sydney, not Perth.` A short correction can use a unique old value to identify the fact. If both Alice and Dana live in Perth, include the person and field.
- `Mia: [2018] Maybe Alice lives in Sydney.` A tentative correction requires `yes` to the clarification, then `approve` at a separate prompt. Either `no` or `unsure` skips the replacement.

## Drafts and review

Each speaker has a separate draft. A prefix applies to one line, including a command. Mia can correct only Mia’s reports. If Jin reports a different city for Alice, the current answer can be **Conflict**. Each speaker’s report remains in the history.

| Command | Effect |
| --- | --- |
| `/pending` | List every speaker’s pending messages. |
| `Jin: /pending` | Show only Jin’s draft. |
| `/review` | Review the first speaker’s draft. Use `Jin: /review` for Jin. |
| `/cancel` | Drop the first speaker’s draft. Use `Jin: /cancel` for Jin. |
| `/help` | Show a short example. |
| `/quit` | Exit and discard all pending drafts. |

Use one message per line. A draft can contain up to 12 turns and six claims. Each turn can contain up to 180 characters and 48 tokens. Enter a complete fact per statement. A later qualification can affect pending claims, as in the example below.

~~~text
Alice likes red.
Alice works as a pilot.
I am unsure about Alice’s colour.
/review
~~~

Review collects all **ASK** replies before offering any writes. For a pending claim, only `yes` makes it eligible for approval. A **HOLD** cannot be approved. Each eligible change needs its own `approve` or `skip`. Giving `cancel`, an empty response or an unexpected reply at a prompt discards the entire review, including earlier approvals in that draft. A completed review closes the draft. Ordinary messages cannot authorize changes.

The model can miss a correction or attach uncertainty to the wrong fact. Inspect each preview and cancel if the proposal is wrong. An excluded message leaves the earlier draft intact. Review one change per person and field at a time. This interface does not retract facts.

## Dates, questions and saving

- An optional `[YYYY]` on the first message sets the effective year for the whole draft. Undated events affect the current view only. A later saved event for the same field can block a backdated correction.
- Ask dated questions with an as-of phrase. Questions read only approved history and do not count towards the draft limit. A question mark selects the read-only path. Some unpunctuated questions are recognised too.
- Supported fields are city, colour, job, trusts, helps and follows. Use [the supported values](lnca/tokens.py) and registered people. To start with your own names, add `--names Alice Ada Bea --sources Mia Jin`. Earlier chat files keep their original names and sources.
- Only approved changes reach the ledger. Each saved event includes the speaker’s entire draft in plaintext, which may include skipped details, checks and small talk. A confirmed change also includes its question and affirmative reply. A correction identifies the earlier sequence and fact. Use fictional data.
- Use one writer per file. If another session changes the file, reopen it before reviewing. Pending drafts and review replies do not survive exit.

Run `python -B -X utf8 tests/test_chat113.py -v` for the offline integration tests with temporary files.

## Checking replacement direction

For instructions using “replace”, the review step checks that the value before “with” matches the saved value and the value after it matches the proposal. A mismatch blocks review. The model can also miss the instruction entirely. Restate the full correction with the person's name, field and new value. This safeguard was added after the independent study.
