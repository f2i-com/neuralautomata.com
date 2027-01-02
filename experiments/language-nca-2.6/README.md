# Language NCA 2.6

A local research build for reading stories and learning from feedback. [Language NCA 2.5](https://neuralautomata.com/experiments/language-nca-two-five/) is the public release. Nothing in these HTML files needs a network service.

| Open after extraction | Try it |
| --- | --- |
| [Chat](chat/Language%20NCA%202.6%20Chat.html) | Teach a fact or a phrase, swap voices, return to a task or attach a book. |
| [Book Mode](book/Language%20NCA%202.6.html) | Follow characters, chapter limits and the exact passages behind an answer. |
| [Reader study](study.html) | Compare the frozen readers and inspect decisions, evidence and errors. |
| [Conversation study](chat/study.html) | Inspect the dialogue pairs, template and learned writing, neural policies and controls. |

## Teach the bot by reading

In Chat, choose **Teach**, paste the following into the note field and select **Find facts**.

> Mira lives in York. Orla trusts Mira.

Ask “Where does the person Orla trusts live?” before reviewing the two records. The answer should be withheld. Approve both, and ask again. The answer is **York** with two sources. In Memory, correct York to **Perth**, then ask again. Forget that record and the chain loses its answer. This works with a small set of direct statements and a single current value per subject and relation. A proposed fact still needs a person to decide what it means and whether to save it.

## Teach the bot to respond differently

In **Teach**, pair “blue lantern rising” with **Celebrate**. Try “Blue lantern rising today!” and open **Diagnostics**. The personal classifier changes its weights when it replays approved examples. A second lesson with the same phrase and **Empathise** supersedes the first. Undo it to restore the original behaviour. The inspector reports the norm of the learned weights, similarity, and whether the controller used the decision.

This changes a small response classifier. It cannot grant write access, edit the reader, or learn the contents of a whole book as model weights. An attached book is local evidence for scoped answers. Detach it to resume ordinary chat. Book Mode and Chat keep separate shelves.

## A five-turn restart check

1. Say “After the import, check the citations.”
2. Say “My preferred city is Perth.” Approve it.
3. Say “Correction, my preferred city is Sydney.” Approve the correction. Switch the voice to Professional.
4. Say “Back to that. What was the next step?” Look for the citation check. Close and reopen the same file in the same browser with persistent storage enabled.
5. Ask “What is my preferred city?” Look for Sydney. The earlier Perth record is still available in history until forgotten.

The interface states whether it can save to IndexedDB. In temporary mode, closing the page discards the session. Browser storage can be cleared. Local user names separate data by convention and offer no authentication. Do not use shared browser storage for sensitive material. Erasing a user removes that user's local Chat data and Chat bookshelf. Previously exported files and separate Book Mode imports remain separate.

## A three-chapter test

Save the following as a UTF-8 text file and import it in Book Mode, or use the sample in Chat’s book selector.

```text
Chapter 1

Dr. Mira Vale owns the lighthouse. Her friends call her Pip.

Chapter 2

Pip trusts Leo Park. Leo Park lives in Hobart.

Chapter 3

Sam Vale arrived. He lives in Perth.
```

At chapter one, “Who does Pip trust?” lacks evidence. At two, ask “Who does Dr. Vale trust?” and “Where does he live?” The answers are Leo Park and Hobart. At three, “Where does Vale live?” needs clarification. The reader can follow an adjacent pronoun across some chapter breaks. A scene change or several possible antecedents can block the link.

## Results

| Reader | Main stories | Harder stories | Exposed earlier stories |
| --- | ---: | ---: | ---: |
| 2.5 | 42/320 | 16/128 | 33/60 |
| Literal names | 78/320 | 25/128 | 43/60 |
| Names and aliases, pronouns disabled | 208/320 | 46/128 | 60/60 |
| Handwritten antecedent selection | 232/320 | 53/128 | 60/60 |
| Frozen 2.6, learned selection | 232/320 | 53/128 | 60/60 |
| Revised 2.6 after inspecting errors | 254/320 | 58/128 | 60/60 |

The metric requires the action, normalized values and exact supporting sentence set. The frozen comparison is the generalisation test. The last row reuses these examples for development. There were 22 and five gains respectively with zero exact-score regressions. The revised reader still misses many relationships, especially on the harder set. The controlled 10/10 planted answers and 16/16 retained guided novel results are separate from these tests.

| Conversation measure | Result |
| --- | ---: |
| Default controller on visible kit | 24/24 decisions, 12/12 complete pairs |
| Last message only on visible kit | 8/24 decisions, 0/12 pairs |
| Default controller on independent phrasing | 13/40 actions, 1/20 pairs |
| Personal lessons with one additional word | 8/8 |
| Personal lessons on distant paraphrases | 0/8 |
| Reviewed factual chains, one to six reads | 72/72 after approval and again after correction |

Use the default rules and template for the demonstration. The learned policies and writer are experiments. On the synthetic challenge, the communicating grid and independently trained cells without communication tied across three seeds. Neither the cellular advantage nor open-ended conversational understanding is established. See [methods, controls and limitations](METHOD.md).

## Reproduce locally

Use Node 24 and Python 3.11 from this directory. No Python package is needed for the saved checkpoint replays. The full check rebuilds both viewers in memory and replays all seven original reader variants in an isolated temporary directory. `replicate.py` places the sealed identity file back at its original path there, leaving the revised app untouched.

```sh
python -B -X utf8 verify.py --replay
python -B bundle.py
```

For the optional book tests, save the pinned raw editions of [Alice’s Adventures in Wonderland](https://raw.githubusercontent.com/GITenberg/Alice-s-Adventures-in-Wonderland_11/master/11.txt) and [Pride and Prejudice](https://raw.githubusercontent.com/GITenberg/Pride-and-Prejudice_1342/master/1342-0.txt) in `kit/runs/alice.txt` and `kit/runs/austen.txt`. The tests check the editions. The full texts are excluded from the package.

```sh
python -B -X utf8 verify.py --novels
python -B book/pack.py
python -B chat/pack.py
python -B study.py
python -B chat/study.py
```

Optional training and browser work should run in a separate copy. These commands regenerate checkpoints or reports. Timings and hardware-specific training results may differ. Install a suitable PyTorch build and Playwright per [requirements.txt](requirements.txt), plus local browser binaries.

```sh
python -m playwright install chromium firefox webkit
python -B book/test_browser.py
python -B book/test_austen.py
python -B chat/test_browser.py
python -B fit.py
python -B chat/train.py
python -B chat/train_writer.py
```

Run `python -B bundle.py --manifest` only when deliberately building a new package from reviewed files. The supplied manifest checks the recorded build. The source, weights, fixtures, browser reports, generated viewers, original model locks and comparison traces travel together.
