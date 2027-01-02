# Chat with Language NCA 1.16

The chat can hold a possible correction while the speaker thinks it over. A later decision can put it up for review or withdraw it. Only approval at review appends a record to [SoftN XDB](XDB.md).

Run from this experiment directory with [the Python packages](requirements.txt) installed and Node.js on your path. Choose a new file in an existing folder. Omit `--xdb` for a temporary session. The [writer](review_study/application.py), cellular reader and XDB run locally.

~~~sh
python -B -X utf8 chat_review.py --xdb ../study116.json
~~~

The updated entry point is [chat_review.py](chat_review.py). The original [chat116.py](chat116.py) remains available to reproduce the earlier study. To try the punctuation fix after saving Perth, enter “Replace Perth with Sydney, please.” and inspect the draft with /pending. Enter “Actually, cancel that.” before /review to withdraw the request.

## Start with one saved fact

Enter one line at a time. Check Mia, 2012, Alice and Perth at the prompt before approving.

~~~text
Mia: [2012] Alice lives in Perth.
Mia: /review
approve
~~~

## Imagine a change

~~~text
Mia: If Alice moved from Perth to Sydney, we would need to update her address.
Mia: /pending
Mia: /review
Where does Alice live?
Mia: /cancel
~~~

The draft should retain the hypothetical with **0 pending** changes. Review leaves this conversation open without requesting approval. The saved answer remains Perth. The last command discards the discussion.

## Decline someone else's suggestion

~~~text
Mia: [2018] A friend suggested changing Perth to Sydney.
Mia: No, keep the original.
Mia: /review
Mia: /cancel
~~~

Neither the friend's suggestion nor Mia's refusal should put a change up for review.

## Change your mind twice

~~~text
Mia: [2018] Replace Perth with Sydney.
Mia: Actually, leave it as it was.
Mia: /review
Mia: On second thought, go ahead.
Mia: /review
skip
~~~

Mia withdraws the proposed change before the first review. The next message should bring **Perth → Sydney** back for the second review. Check all three turns in the evidence. Choosing `skip` leaves Perth on file.

## Adopt a suggestion and save it

~~~text
Mia: [2018] A friend suggested changing Perth to Sydney.
Mia: I agree. Go ahead with that change.
Where does Alice live?
Mia: /review
approve
As of 2017, where does Alice live?
Where does Alice live?
~~~

The answer stays Perth until approval. Check the old event, the new value and both messages in the prompt. Approval appends record #2 and keeps the original. The 2017 answer should be Perth and the current answer Sydney. Type `/quit`, reopen the same file and repeat the two questions to check persistence.

These are short, controlled exchanges. Keep the decision next to the proposed change. A speaker can be misunderstood, especially with a new topic, ambiguous names or indirect language. If the preview is wrong, discard the draft with `/cancel` and state the person, field and value explicitly.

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
- Outside a review, bare `yes`, `no`, `approve` and `skip` are ignored. Answer **ASK** prompts first. Only `yes` qualifies a tentative update for review. Each eligible write needs its own `approve` or `skip`. A **HOLD** cannot be approved. Entering `cancel`, an empty reply or an unexpected answer at a prompt discards the entire review, including earlier approvals in the draft.
- Use fictional data. Approved records contain supporting draft text in plaintext, which can include skipped details. Use one writer per file. If another session changes the file, reopen it before reviewing.

Run `python -B -X utf8 tests/test_chat116.py -v` for terminal tests using disposable files.
