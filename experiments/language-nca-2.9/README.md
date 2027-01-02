# Language NCA 2.9 · Recognising the same idea

Can a personal reply learned from one sentence work when the next message shares almost none of its words? This offline experiment adds an optional meaning matcher to Language NCA 2.8 Chat. It runs locally in a browser.

## Try a comparison

1. Open [Chat](chat/Language%20NCA%202.9%20Chat.html) and choose **Compare meaning**. Press **Compare** on the built-in example.
2. The lesson “The overnight build passed.” and the message “Every check on the nightly run came back green.” score 0.64 against a cutoff of 0.54. Try **Opposite** and **Uncertain** to see when the app holds back.
3. Choose **Reworded** and **Save first phrase as a lesson**. Compare again. Use **Try in chat** to test transfer before teaching the rewording. This enables meaning matching in this tab and fills the draft for you.
4. Use **Learning** to mark a particular wording as the same or different, inspect examples or remove one. Switch matching off in **Experiment settings**. Reloading also switches it off.

A score is a matching signal, not a probability. The matcher can suggest a social response such as celebration or empathy. It cannot establish a fact, authorise a change or fire a reminder. Other conversation routes can take priority. Book Mode remains [version 2.7](book/Language%20NCA%202.7.html).

## What changed

[Explore the 200 decisions](study.html) or read the [method and controls](METHOD.md). Forty reserved scenarios each test two valid rewordings and three messages where reusing the lesson would be wrong. The figures count **actual personal responses selected**, including any later overrides by the controller.

| Held-out message | 2.8 | 2.9 with matching on |
| --- | ---: | ---: |
| Close paraphrase matched | 1/40 | 7/40 |
| Distant paraphrase matched | 0/40 | 9/40 |
| Wrongly triggered a personal response | 0/120 | 2/120 |
| All decisions correct, including withholding | 121/200 | 134/200 |

For example, a lesson about Tali forgetting a birthday also worked for “It really hurt my feelings that my birthday slipped Tali’s mind.” The two mistaken matches changed *tonight* to *last night* and changed naming a puppy to deciding against naming it. Marking these as different prevented both on replay. Feedback was given **after** evaluation and does not count toward the results.

The trained comparison model alone found 26 of 80 paraphrases with one false match. The combined system found 16 with two false matches. In a separate test, offering four extra examples per lesson left retrieval at 8/16 and increased mistaken responses from 2 to 5. Automatic meaning matching stays off by default. The next experiment should compare the classifier and controller on new minimal pairs about time, intent and changes of mind, including explicit examples of when to withhold a response.

## Reproduce locally

The apps include their weights and fonts. Extract the archive before opening the HTML files. Check the storage indicator before expecting lessons to persist. Chromium and Firefox used persistent storage here. WebKit used temporary storage for local files.

With Python 3.11 and Node 24, run these commands inside this folder. The default verification uses the supplied data and needs no package installation or network.

```sh
python -B -X utf8 verify.py
python -B bundle.py
```

Verification checks hashes, assembles both apps, runs conversation, storage and feedback tests, repeats the held-out and transfer experiments, and checks the browser report fingerprints. See [METHOD.md](METHOD.md) for live browser tests and optional retraining. Licenses and model changes accompany the code in [NOTICE-2.9](NOTICE-2.9), [NOTICE](NOTICE), [LICENSE](LICENSE) and viewer/assets.
