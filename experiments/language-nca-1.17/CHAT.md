# Chat with Language NCA 1.17

Alice lives in Perth. A friend suggests Sydney instead. What changes when Mia takes back her objection? What if she takes back her request? The [writer](stance/writer.py) reads the conversation, and the terminal keeps each speaker’s discussion separate until review.

## Start with a saved fact

Install the [Python dependencies](requirements.txt) and make Node.js available on your path. Run from this directory with a new file in an existing folder. Omit `--xdb` for a temporary session.

~~~sh
python -B -X utf8 chat117.py --xdb ../study117.json
~~~

Enter one message per line. Check the proposed speaker, year, person and city at the prompt before approving.

~~~text
Mia: [2012] Alice lives in Perth.
Mia: /review
approve
~~~

## Change one word

First try withdrawing a request. The suggestion alone creates no pending write. Withdrawal should leave no correction to approve. The conversation stays open for a further turn until you clear it with `/cancel`.

~~~text
Mia: [2018] A friend suggested changing Perth to Sydney.
Mia: I withdraw my request.
Mia: /pending
Mia: /review
Where does Alice live?
Mia: /cancel
~~~

Repeat the opening and change only “request” to “objection”.

~~~text
Mia: [2018] A friend suggested changing Perth to Sydney.
Mia: I withdraw my objection.
Mia: /pending
Mia: /review
unsure
Where does Alice live?
~~~

The writer should show **ASK** for Perth → Sydney. Withdrawing opposition leaves the actual decision open. At the clarification prompt, `no` and `unsure` leave the original fact intact. Either way Alice still lives in Perth in the approved history.

Try the same comparison with both nouns in one sentence. “I withdraw my objection, not my request” should ask for clarification. “I withdraw my request, not my objection” should leave no correction. “I did not withdraw my objection” and “My friend withdrew her objection. She says to go ahead” should also leave the change on hold. Begin each example with the suggestion above and clear any open draft before trying another.

## Add an explicit decision

~~~text
Mia: [2018] I object to changing Perth to Sydney.
Mia: /review
Mia: I withdraw my objection. Go ahead with the change.
Mia: /review
skip
Where does Alice live?
~~~

The first review leaves the discussion open without offering a change. The explicit go-ahead should produce **REVIEW**. Check both messages and the prior event before deciding. Here `skip` keeps the original fact.

## Confirm and approve separately

~~~text
Mia: [2018] A friend suggested changing Perth to Sydney.
Mia: I retract my objection.
Where does Alice live?
Mia: /review
yes
approve
As of 2017, where does Alice live?
Where does Alice live?
~~~

The initial question reads Perth. At review, `yes` confirms the proposed meaning. The next prompt shows the evidence and asks for a separate approval. Approving appends Sydney as of 2018. The 2017 answer remains Perth. Exit using `/quit` and reopen the same file to check both answers again.

## Drafts and limits

| Command | Effect |
| --- | --- |
| `/pending` | Inspect all drafts. Use `Jin: /pending` for Jin alone. |
| `/review` | Clarify and review the default speaker’s draft. Use `Jin: /review` for Jin. |
| `/cancel` | Discard a temporary draft while preserving saved history. |
| `/help` | Show the built-in example. |
| `/quit` | Exit and discard pending drafts. |

- Each speaker has a separate draft. Mia is the default. A registered source prefix applies to one line. Enter one fact or proposed change at a time. Questions read approved history.
- Place the year on the first message of a discussion. A newer report can block a backdated edit. A draft allows 12 turns and six claims. Each turn allows 180 characters and 48 tokens. Use the [supported values](lnca/tokens.py) and registered names.
- Outside a review, bare `yes`, `no`, `approve` and `skip` are ignored. Inside a review, each eligible write needs a separate approval. At any prompt, `cancel`, an empty reply or an unexpected answer discards the entire review.
- “Retract my objection” refers to a pending conversation. This editor cannot retract a saved event. Use `/cancel` for an unambiguous way to discard a draft if a sentence is misunderstood.
- Use fictional data. An approved [XDB record](XDB.md) includes the supporting discussion in plaintext, possibly including details you skipped. Keep one writer per file. A stale draft or changed file can invalidate review.

Run `python -B -X utf8 tests/test_chat117.py -v` to check this behavior on temporary files.
