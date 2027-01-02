# Anonymous response review

**Human ratings are pending.** These are unused review forms for two independent readers. No form was distributed and no judgement has been collected.

The public archive omits the coordinator mapping. The local coordinator can regenerate it with the build command. The blinded forms and their checksums remain verifiable on their own.

## For the coordinator

Give each reviewer only the [rubric](rubric.md) and their assigned HTML file. Each page works offline. The forms contain the passage, earlier questions and conversational replies, the current question, and one candidate reply per screen. They do not include model identities, reference answers or automatic grades. Keep the mapping, source code and experimental results separate from the reviewers. The shuffled codes support a blind task for readers who receive only their forms. Anyone with the source package can reconstruct the mapping.

- [Reviewer 1](reviewer-1.html)
- [Reviewer 2](reviewer-2.html)

Each person rates 600 items. Use **Save ratings** regularly, especially before taking a break. To continue, import the downloaded JSON into the same form. Loading a saved review replaces ratings in that tab. A rating counts only after all three fields are selected. Never collect names or other identifying information in the files.

Run the following commands from the 2.2 experiment directory with Python 3.11 and Node 24. The comparison accepts two JSON exports, matches their codes to common plans and prints per-method counts, mean ratings, disagreement counts and mean absolute gaps. Only items scored by both reviewers contribute. Partial or absent ratings remain labelled. The comparison never edits the original packet.

```sh
python -B -X utf8 review.py --verify
python -B -X utf8 review.py --ratings reviewer-1.json reviewer-2.json
```

## Sampling and rendering

The input is the frozen 2.2 trace of 60 synthetic passages and 300 turns. A reproducible draw with seed 220201 selects one of the three versions of each of 20 designs at each of five question positions. The lone clarification is included deliberately. Selection never uses the scores, the reference answers or the generated wording. The 100 plans contain 81 predicted answers, 18 unknowns and one clarification. There were no unsupported predictions. This sample cannot assess performance on unsupported requests or estimate reliable preference for clarification style. Questions from the same design remain correlated.

The script verifies agreement across the archived conversation, template and decoder modes on action, subject, relation, values, candidates, evidence, path and state. The previous turns for every version of a prompt use the same archived conversation history. Each trial has one of six replies.

1. The ordinary 2.2 conversational reply.
2. The short deterministic template.
3. One of four raw drafts using the original seed 11 INT8 5M, 10M, 25M and 50M exports.

For each size the WebAssembly decoder predicts a two-token frame from the planned action and relation. The 2.2 draft function fills names, values and choices from the same plan. The raw drafts bypass the safety fallback used in the ordinary application. These are frozen-plan rendering comparisons. They measure no difference in retrieval or reasoning across sizes. The four renderers share a surface vocabulary, and 35 of the 100 prompts have identical text from all six methods. A repeated response still gets its own rating. No language service supplied responses.

The script compared all 300 regenerated 5M drafts with the archived drafts before building either packet. The [manifest](manifest.json) records input and output hashes. The [frame cache](frames.json) contains emitted frames and model digests. Verification rebuilds the forms from the saved frames and checks byte identity. Regenerating fresh frame predictions also requires the four original 2.0 exports and their manifests under `../language-nca-2.0/runs/main/{size}-11/`.

```sh
python -B -X utf8 review.py --build
python -B -X utf8 review.py --verify
```

The page and rubric adapt the 2.0 reading study. The two form orders and opaque codes use separate random seeds. Both pages were exercised in offline Chromium at a 375-pixel viewport, including navigation, zero-valued support, export and resume. Those software checks produced no human ratings.
