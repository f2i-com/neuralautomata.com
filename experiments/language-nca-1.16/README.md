# Language NCA 1.16 | When does a suggestion become a decision?

[Open the offline lab](viewer/Language%20NCA%201.16.html) · [Try terminal chat](CHAT.md) · [Method](METHOD.md) · [Reproduce the studies](REPRODUCE.md) · [XDB and approval](XDB.md)

A friend suggests changing Alice's city from Perth to Sydney. What should happen if Mia agrees, hesitates or changes her mind? The experiment tests whether the writer can identify a decision about an earlier fact while keeping unapproved ideas out of memory.

![The offline lab comparing an accepted suggestion with a refusal.](viewer/preview.png)

Try **Suggestion** and **Try refusal**. The two messages share the same opening. Change only the reply and inspect the proposed correction. Next try **Changed mind** and **Try reversal**. The current answer stays Perth until you approve a change. History should still give Perth for 2017.

## Follow-up on punctuation, cancellation and review

The current lab passes all five reported cases and 36/36 punctuation and direction checks. Under **More examples**, try **Punctuation** and **Cancel request**. The original wording stays intact for approval, including commas.

A separate [210-case review study](review_study/README.md) found 13 unwanted proposals in the current application. Requiring agreement with a trained validator reduced that count to one but also reduced genuine changes captured from 18 to 9 out of 30. The validator remains an experimental comparison. Manual approval protects saved facts. The same [application checks](review_study/application.py) run in the [updated terminal](chat_review.py) and [viewer](viewer/commitment/review.js).

## Fresh test of the refined reply model

The [second panel](challengeB/README.md) contains 216 two-message conversations in 36 matched groups. Each runs under four speaker and registry assignments. This gives 864 trials. Exact scoring requires either one correctly linked correction ready for review, or no proposal. A correct refusal to edit can still come with a mistaken explanation.

| Final outcome | 1.15 | Initial 1.16 | Final 1.16 |
| --- | ---: | ---: | ---: |
| Imagined change stays hypothetical | 116/144 | 144/144 | 144/144 |
| Another person's suggestion remains open | 108/144 | 144/144 | 144/144 |
| Speaker adopts the suggestion | 4/144 | 76/144 | 120/144 |
| Speaker rejects the suggestion | 100/144 | 144/144 | 144/144 |
| Speaker cancels their own request | 60/144 | 128/144 | 144/144 |
| Speaker reverses an earlier refusal | 3/144 | 48/144 | 92/144 |
| **Exact decisions** | **391/864** | **684/864** | **788/864** |
| Unwanted proposals eligible for approval or clarification | 172 | 12 | 0 |

The refined writer caught **212 of 288 actual changes** and left all 576 other cases alone. It labelled the opening as hypothetical in 136/144 hypothetical trials and as a suggestion in 132/144 unresolved suggestion trials. It handled all six variants together in 80/144 matched groups. The 76 missed changes came from 19 distinct wordings. For example, “Actually, I withdraw my objection. Use the proposed job title.” withdrew a refusal. The controller treated the word “withdraw” as cancelling the edit.

The reply network's top label was “decided” in 52 of those 76 misses. The same label appeared in 24 no-change cases. Removing the safeguards would discard useful evidence. The next experiment should learn what a cancellation refers to and whether a later clause supersedes it. Cases involving two simultaneous changes also need their own test.

## Controls and limitations

* With only the opening, the final system scored 500/864. With only the reply, it scored 542/864. An always-empty response scores 576/864. Neither isolated turn produced an exact replacement on this panel.
* The two other training seeds scored 784 and 788, both with zero unwanted proposals. Every seed used the same deterministic controller. The [results](refinement/score.json) reflect both learned language and explicit policy.
* [JavaScript replay](refinement/parity.cjs) matched Python proposals for all 864 cases. Reopening XDB preserved every earlier value and unrelated field. No final case needed an ASK clarification, so the three simulated clarification replies produced identical results. Approval remains a separate user action in the viewer and chat.
* The writer assumes one identifiable alternative, registered names and six supported fields. These are short, independently authored test conversations with repeated assignments. The absence of false edits here cannot guarantee safe automatic writes in free conversation. Inspect the evidence before approving.

## How the revision changed the outcome

On the [first independent panel](challenge116/README.md), 1.15 scored 412/864 and [initial 1.16](results/score116.json) scored 622/864. Initial 1.16 recognised 60/288 actual changes. Eight cancelled edits could still reach clarification. We inspected these results, continued training the reply model and added checks for stale requests and the direction of a proposed change. On a [development rerun](results/development116.json), the revised writer reached 772/864. The table above uses separate conversations written for the second evaluation.

On two earlier [single-message studies](results/continuity116.json), 1.16 matched 1.15 at 808/864 on the original set and fell from 736 to 723/864 on the revised set. It made no unwanted proposals on either set. The four known hypothetical controls now all stayed silent. There were two unwanted proposals from 1.15. The revision only changes multi-message handling.

See [the viewer guide](viewer/README.md) for additional examples. The [training and evaluation guide](REPRODUCE.md) identifies the original and revised checkpoints and their separate input locks.
