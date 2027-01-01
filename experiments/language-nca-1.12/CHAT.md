# Conversation with Language NCA 1.12

Run from the experiment directory with [the Python packages](requirements.txt) installed and Node.js on your path. The writer, question planner, cellular memory and SoftN XDB run locally.

~~~sh
python -B -X utf8 chat112.py
~~~

## Try overlapping facts

Enter one line at a time in a fresh session. The speaker defaults to Mia.

~~~text
[2018] Alice lives in Sydney.
Alice likes red.
Thanks for waiting.
I am unsure about Alice’s colour.
Where does Alice live
/pending
/review
~~~

Look for **FOLLOWUP** after the fourth message. The draft should show **REVIEW** for Sydney and **ASK** for red. Pending changes stay out of the answers. Alice's city is still unknown at this point.

1. Check that the question asks whether Alice likes red. Enter `unsure` to skip that change.
2. Check the year, speaker, original messages and proposed city. Enter `approve` for Sydney.
3. Ask `Where does Alice live?`, then `What colour does Alice like?`. In a fresh chat the saved answers should be Sydney and Unknown. `As of 2017, where does Alice live?` should also return Unknown.

The writer can misread a message or attach doubt to the wrong fact. Check every proposal. If the wording or the proposed result is wrong, cancel and rephrase it.

## Conversation and review

- Enter one message per line. The model classifies statements, follow-ups, small talk and questions. Use a complete supported fact per statement. Add a qualification in its own message. There is no need to mark where the qualification starts.
- A speaker prefix applies to one line. For example, `Jin: Ada lives in Perth.` starts or extends Jin’s draft. An unprefixed next line belongs to the first speaker. Each speaker has a separate buffer.
- An optional `[YYYY]` at the start of the first statement dates that whole draft. Undated changes affect the current view only. Ask historical questions with an as-of phrase.
- Questions use approved history and do not consume a draft turn. A question mark always selects the read-only path. The model also recognises unpunctuated questions, with a further check for common question openings. Unsupported questions may return no answer.
- The first fact opens a draft. Small talk and follow-ups before that are skipped. A draft can contain up to twelve messages and six facts. Each message can use up to 180 characters and 48 tokens. Avoid two changes to the same person's field, retractions or multiple statements on a line. Check the displayed route and draft after each line. An excluded message does not alter earlier proposals.

| Command | Effect |
| --- | --- |
| `/pending` | See pending messages for every speaker. |
| `Jin: /pending` | See only Jin’s draft. |
| `/review` | Review the default speaker’s draft. Use `Jin: /review` for Jin. |
| `/cancel` | Drop the default speaker’s draft. Use `Jin: /cancel` for Jin. |
| `/help` | Display a brief example. |
| `/quit` | Exit and discard pending drafts. |

At review, **ASK** requires a reply of `yes`, `no` or `unsure`. Only `yes` makes that claim eligible for review. A **HOLD** is ineligible. After all clarifications, each eligible proposal needs its own `approve` or `skip`. No action is saved until all prompts are complete. Entering `cancel`, an empty reply or an unexpected answer at a prompt discards the entire review including any earlier approvals for this draft. Reviewing or cancelling a draft closes it. Old replies do not carry into another review.

## Saving and reopening

~~~sh
python -B -X utf8 chat112.py --xdb ../study112.json
~~~

Choose a file in an existing directory outside the study. Running the same command reopens it. The [XDB chat wrapper](XDB.md) stores the name registry and approved events. Each saved event includes the speaker’s complete buffered text in plaintext, including skipped details and small talk. A confirmed claim includes the question and affirmative reply. Use fictional data. Pending drafts exist only in the current session. Use one writer per file and reopen if the file changes externally.

Fresh chats include Ada and Bea alongside the earlier default names. Older chats keep their saved names and sources. For a new session, use `--names Alice Ada Bea --sources Mia Jin` to choose a registry. Run `python -B -X utf8 tests/test_chat112.py -v` to check the offline workflow with temporary files.
