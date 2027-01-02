# Language NCA 2.8

**When should a bot act on something you said earlier?** This offline experiment tests whether it can wait for evidence, learn how to respond and recover from mistakes.

[Open Chat](chat/Language%20NCA%202.8%20Chat.html) · [Explore five experiments](study.html) · [Review anonymous replies](response/review.html) · [Read a book](book/Language%20NCA%202.7.html) · [Methods](METHOD.md)

Extract the ZIP before following local links. Each app contains its fonts, models and worker. No account or model download is needed. The original 2.7 Book Mode and its chapter-limited reader are unchanged.

## Try a pending request

In a new chat choose **Try a score change**, then send each line below as a separate message. This is the replay recorded by the actual worker in [the trace](results/conditions.json) and by [the browser tests](results/browser.json).

| Your message | Alice |
| --- | --- |
| The old build got 8 out of 10. If the score drops, ask which test slipped. | I’ll wait for a score below 8/10. |
| I just made a cup of tea. | Enjoy your tea! |
| I got 9 out of 10 😅 | That’s up from 8/10 to 9/10. Nice work! |
| I got 7 out of 10. | Which test slipped? |
| The import test. | Thanks, that was the import test. |

Open **2 sources** after the question to see the instruction and new score. Use Memory to inspect, edit, pause, resume or cancel a request. Undo reverses the latest administrative change. For a comparison with the immediately prior result, specify “from the previous run”. The default baseline stays fixed. Requests last up to 256 further user turns in the same conversation. A new task suspends general observations until you return to the topic. Use “End this task” to expire active requests. “No more questions” suspends questions until “You can ask again”. A fresh result is required.

## Teach a response

Choose **Teach a follow-up**, send the proposed lesson and approve it in Memory. Try “I finished restoring the old motorbike.” Then try “The short film is finished. No questions please.” Select **Project decoder** in Experiment settings to compare generated wording. **Use this wording** records an approved style example. **Undo wording** removes the last one. The default template remains the most predictable option. The new decoder applies to the reviewed project plan only.

You can teach “The copper kettle sings” as Celebrate and “The copper kettle leaks” as Empathise in Learning. Try “The copper kettle is singing” and “The copper kettle is boiling”. Diagnostics separate the personal proposal from the response actually used. Forget phrase removes all its approved versions and rebuilds the affected personal model. Original conversation messages stay in their chats.

## Results and limits

- **Conditional requests.** The frozen 2.7 app asked in all 121 score combinations. The revised controller asked on all 55 actual drops and waited on all 66 other outcomes. It passed all 76 kit events, state and evidence included. The wider controlled test passed 120/120. Unfamiliar requests are still fragile. In a further set of 20 independently written pairs, the first run missed all 20 eligible requests. Allowing “ask me once” recovered four. Broader changes recovered 13 with zero false questions on the same 20 negative cases. These are retests. No unseen estimate is available for those last changes.
- **Contrast and meaning.** On 36 separately authored examples, correct personal decisions rose from 19 to 22. False activations fell from four to zero. Both systems missed all 12 distant paraphrases. See the [contrast report](contrast/REPORT.md).
- **Learning over time.** Across three 1,000-lesson random streams, weights alone retained 1,780 of 3,000 actions. The full application returned all 3,000 originals. Better handling of tense came with a severe reduction in transfer to everyday paraphrases. See the [retention report](retention/REPORT.md).
- **Project replies.** The final reader handled 11 of 12 new utterances and all eight kit inputs. All writers tied on those automated criteria. [Review the anonymous comparisons](response/review.html) before opening the [writer report](response/REPORT.md) if you want to rate them yourself. No human preference claims are made.

## Storage

The 2.8 database is separate from 2.7. In an empty saved profile, open **Chat options → Copy 2.7 chats** to copy personal chats, lessons and facts from the same browser origin and user. Book conversations and pending reminders stay behind. The source remains available in 2.7. Browsers can isolate local HTML files, so a source may be invisible on another path. Browser data is local to the device. Profile export only carries the personality. It cannot restore a lost personal model.

Local users are labels with no authentication. Avoid sensitive material on shared devices. Chromium and Firefox persisted across reloads in the test environment. WebKit ran in temporary mode. Check the status at the top of the chat. Temporary sessions clear on reload. No content is uploaded by these offline apps.

## Reproduce

Use Python 3.11 and Node 24 in this directory. The standard check needs no extra packages. It rebuilds the apps in memory, verifies the recorded browser fingerprints, replays the fixed and unfamiliar conversations, checks the learned outputs, validates individual retention traces and checks the study page.

```sh
python -B -X utf8 verify.py
python -B bundle.py
```

Optional training and browser checks use requirements.txt, NumPy and local Playwright engines. The long retention replay can take several minutes. See each experiment report for its training details.

```sh
python -B chat/pack.py
python -B book/pack.py
python -B study.py
python -B tests/browser.py
python -B response/browser.py
python -B chat/test_browser.py
python -B book/test_browser.py
python -B controls/train.py --verify
python -B contrast/refit.py
node retention/run.cjs verify
```

The study includes its own data. Edits to a frozen source invalidate the manifest. For a new research build regenerate the related experiments first, then run `python -B bundle.py --manifest`. The upstream kit is under kit28. Its reference-only scores are distinct from the app results.
