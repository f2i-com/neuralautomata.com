# How Language NCA 1.13 decides what to check

## Identifying the earlier fact

An address is a speaker, a subject and a field. The [writer](writer113.py) replays the speaker's earlier XDB events in effective-year order, breaking ties by arrival sequence. Undated events count as current. Retractions remove an address. The writer considers only the latest active assertion at each address as of the draft date. It blocks edits to an address with a later report from that speaker. A pending proposal takes precedence over the same saved address. Other speakers can still disagree at read time.

The [1.12 classifier](routing/model.py) first scores the incoming turn. Questions bypass the new network. For other eligible messages the network compares the wording separately with each earlier candidate. This allows a statement initially classified as chat to trigger a saved check or correction. The [1.10 extractor](writer110.py) still handles fresh assertions. A bare reference to “both facts” with exactly two pending proposals defaults to those two unless the wording includes a registered argument or explicit saved-record cue.

A draft has one speaker and effective year, at most twelve turns and six claims. Each message permits 180 characters, 48 tokens and 40 characters per token. The registry supports twelve names, four sources, three directed relationships and four values for each of city, colour and occupation. The study uses synthetic English with explicit identifiers. It does not test general dialogue or unrestricted databases.

## What the model learned

The [generator](language113.py) samples pending follow-ups from the previous experiment, irrelevant uncertainty, background turns, focused doubt and corrections. Some corrections omit the subject, suggest a tentative value or reverse the arguments to reaffirm the existing value. Target labels are NONE, CHECK, UPDATE and TENTATIVE. Two token outputs identify proposed values and reference cues.

Each [training run](train113.py) starts from the corresponding 1.12 reference checkpoint. Only this 178,694-parameter network is adapted. The input combines 192 frozen features from the small decoder, 256 spelling features, six argument markers and six field indicators. These markers encode supplied facts and registry matches. A projection to 80 dimensions feeds contextual layers of widths 96, 80 and 64. Pooled features pass through a 96-unit hidden layer. The token heads operate on the last two contextual layers.

The loss adds the four-way cross-entropy to 1.4 times the masked token loss with positive weights 6 and 3. AdamW uses weight decay 0.012 and a cosine schedule from 0.0011 to 0.00008. Feature dropout is 0.05 and gradient norms are clipped at 1. Each run uses 2,150 batches of 128 candidate comparisons. The streams for seeds 11, 23 and 47 consumed 136,553, 136,548 and 136,511 messages respectively. The study and app use the preselected seed 11. The other seeds vary the reference network and its training stream while retaining the shared classifier.

## Decision rules and review

- A CHECK score of at least 0.62 triggers clarification about a pending claim or a read-only question about a saved event. Checking the saved report can never authorize a write.
- If the sum of UPDATE and TENTATIVE reaches 0.62, a correction must supply a distinct typed replacement with token score at least 0.45. The speaker must name the subject or mention an old value that uniquely identifies an active report. A short list of local negation patterns suppresses certain reversed proposals. Multiple plausible edits or a backdated edit can block a draft.
- An UPDATE score of at least 0.90 sends a change to review. Otherwise confirmation is needed first. These scores are uncalibrated. Approval is a separate action for each change. The [terminal](chat113.py) rechecks its draft before applying it. The [browser](viewer/README.md) invalidates replies when the input changes.
- The [review safeguard](review113.py) and its [browser version](viewer/safety/review113.js) were added after the study. They veto a proposal using “replace” unless its old and new values match the order in a narrow “replace A with B” construction. They never create a correction. The raw model results below precede this safeguard. The verification script checks that the safeguard changes none of the main panel decisions.

## Independent panel

A separate agent wrote [48 scenarios](challenge113/README.md) from the field and task descriptions without access to the implementation, training wording or prior tests. The panel was kept separate during development. We fixed the [protocol](eval/protocol113.json), model weights, thresholds, panel and scoring code before evaluation. The first run stopped because a per-reply counter lacked the inner group dictionary. The only repair to those files was to initialize that missing dictionary. [Original hashes](eval/before-repair113.json) and [repaired hashes](eval/frozen113.json) are included. The verifier reconstructs the original scorer digest. The model, panel and metrics stayed fixed.

Each scenario covers two different fields for one subject, with all 30 ordered field pairs represented. Each field appears eight times in either position. Four source and value assignments give 192 contexts. Their two facts are recorded in 2012, with the target position alternating by assignment. Five alternative messages in 2018 start independently from the same saved context. Source, order and scalar values vary together. They are not separately randomized factors.

The primary metric compares the complete ordered proposal list, including operation, disposition, mode and earlier XDB sequence. The paired metric requires a correct target check and silence on the corresponding unrelated message. When the target is removed, the model attaches to the remaining event 12 times in 960 trials. A new assertion without an earlier link is counted separately. The 1.12 control gets the same message with no pending context. It can generate a fresh operation but has no way to link a stored event. It produced the intended new value in 20 explicit and 20 tentative cases and no short cases, including four tentative values sent straight to review. Comparisons with 1.12 on pending drafts are more direct.

The [overlap audit](eval/overlap113.py) replays all three new training streams and replaces known names and values with a shared marker, normalizes case and indefinite articles, and drops punctuation. Three of 240 utterances matched a full normalized training message. Removing all five alternatives for those sets leaves 45 sets and 900 trials. This check does not rule out shared fragments, related templates or overlap with earlier pretraining.

## Storage and secondary tests

The [scorer](eval/score113.py) writes and reopens 384 seed events in one temporary XDB file. Trial identifiers separate contexts. Three independent continuations per message simulate no, unsure and yes to every question, approving every eligible change to expose mistakes. After reopening, each branch combines its original records with only its own appended events. The [cellular reader](history17.py) directly reads the target and other field for 2017 and the latest date. This tests the event log and 4 × 4 cellular replay with given addresses. It does not measure the language reader or isolate a benefit of learned propagation.

| Simulated reply | Events appended | Correct latest target | Other field preserved |
| --- | ---: | ---: | ---: |
| No | 127 | 703/960 | 960/960 |
| Unsure | 127 | 703/960 | 960/960 |
| Yes | 372 | 756/960 | 960/960 |

These are alternative outcomes of the same conversations. A definite correction is still expected under no or unsure because the correct policy would send it straight to review. A tentative correction is expected only after yes. A mistaken clarification can therefore cost a correct update. All earlier readings matched the original reports.

The [secondary checks](eval/continuity113.py) reuse the 1.12 public prompts and stored baseline predictions. In the 128-turn test the model routed 19/32 follow-ups as follow-ups, down from 30/32. The new writer can map a message to chat when it finds no claim needing clarification. A message expressing confidence may leave the draft unchanged legitimately. The older 768 conversations score the actual operations and dispositions regardless of route.

Three further diagnostic constructions ask to keep a value already on file across 192 contexts each. The model proposed no changes for “A, not B” and “I meant A rather than B” when A was already saved. It misinterpreted half of “Replace B with A” under the same conditions. The additional review check was developed on these examples. Its success there is a regression test. An independent test of new word orders and ambiguous replacements is still needed.
