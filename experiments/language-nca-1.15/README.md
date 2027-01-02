# Language NCA 1.15 · Is this a correction?

[Open the offline lab](viewer/Language%20NCA%201.15.html) · [Lab guide](viewer/README.md) · [Terminal chat](CHAT.md) · [Method](METHOD.md) · [Reproduce](REPRODUCE.md)

Mia saved “Alice lives in Perth.” Which of these messages should change the answer?

| Message | Behaviour in the starter lab |
| --- | --- |
| Replace "Perth" with "Sydney". | Propose Sydney for review |
| Jin said, "Replace Perth with Sydney." | Keep the quoted instruction out of review |
| Did I say Perth? Sorry, I meant Sydney. | Propose Sydney for review |
| Did I say Perth or Sydney? | Leave the facts untouched |
| Choose Sydney and leave out Perth. | Propose Sydney for review |
| Choose Perth and leave out Sydney. | Recognise Perth is already on file |

These examples were used in development. Detecting a question does not guarantee that the existing reader can answer it.

![The browser proposes Sydney while the answer remains Perth until approval](viewer/preview.png)

Choose **Quotes**, **Mixed question** or **Direction** and compare the alternatives against the same records. Approve a change and ask where the person Lance trusts lives. The latest answer becomes Sydney. Choosing 2017 retrieves Perth from the earlier record. The browser keeps a temporary XDB image in this tab. Export it before reloading to keep changes. Use fictional data because the evidence contains conversation text.

## How well did it generalise?

We tested 36 new sets of six messages, each with four assignments of names, speakers and values. Each message started with the same two saved facts for its context. The most demanding comparison requires both sides of a pair to be right. An editor must recognise the genuine instruction and leave its counterpart alone.

| Matched pair | 1.14 | First 1.15 model | Revised 1.15 model |
| --- | ---: | ---: | ---: |
| Quoted labels and reported speech | 4/144 | 40/144 | 109/144 |
| Question followed by a correction and question only | 0/144 | 69/144 | 104/144 |
| Abbreviated change and reversed request | 56/144 | 56/144 | 84/144 |
| **Both messages correct** | **60/432** | **165/432** | **297/432** |

The revised model got **709/864 individual decisions right**. Its direct proposals covered 116/144 quoted corrections, 104/144 mixed questions and 84/144 short edits. Allowing extra confirmation brought correct replacements to 322/432. All 144 genuine questions left memory alone. Seven of 144 reported statements led to confirmation requests. Twenty reversals proposed a change even though the intended value was already saved.

The tests use six fields, a limited vocabulary and one person per two saved reports. The four renderings of each template are related trials. These results describe a controlled memory editor.

## Why train twice?

The first network often mistook extra context for reported speech. On the original panel it sent only 16 of 144 genuine quoted corrections directly to review. We varied field names, attribution and word order across the training classes. The revision reached 124/144 on that panel. We used an independently written second panel for the table above to avoid presenting development progress as fresh evidence.

In a separate check with no quotation marks, the model had to distinguish an instruction from another person's recommendation. It handled both sides of 21/24 pairs correctly. There were two mistaken proposals in retellings.

## What the application does before writing

The lab and chat require individual approval. A read-only check never changes XDB. Accepted changes append to history. Across 2,592 simulated branches on the second panel, all historical answers and unrelated fields stayed intact. Approving everything would still have admitted 27 unwanted changes on the yes branch.

A [review check](review115.py) added after scoring catches some attribution and direction errors. It blocked those 27 proposals on the same test and can also suppress genuine requests. For example, “Keep Perth? I meant Sydney.” is blocked because the wording gives conflicting signals. These rules do not contribute to the model scores above.

On a final [16-pair application check](results/transfer115.json), nine pairs were exactly right. Two hypotheticals still prompted confirmation, including “If Alice moved from Perth to Sydney, we'd need to update her address.” Both required an explicit yes and a separate approval before any write. **Check the speaker and intended value before approving.**

The next experiment should distinguish imagined changes and other people's requests from decisions the speaker has made, especially when a later clause changes their mind.

[Second panel scores](revision/score.json) · [All second panel decisions](revision/traces.jsonl.gz) · [First panel scores](results/score115.json) · [Earlier tests](revision/continuity.json) · [Review checks](results/review115.json)
