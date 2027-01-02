# Reserved conversations for Language NCA 2.2

## Scope and provenance

This panel contains 60 synthetic English passages with five ordered questions apiece. A separate assistant authored the stories, questions and answers from the reading task description and inherited project context. During authorship it worked only inside this directory. It did not open other panels, inspect a reader implementation, run the reader, query an external model or use predictions to choose cases. The author knew the skills being targeted and the examples discussed in project history. No human judges have reviewed the labels. The panel tests transfer within a specified vocabulary and cannot establish broad conversational competence. Cross-corpus overlap has not been audited here.

The unit of independence is the **family**. Each of 20 designs has three versions using the same cast, sentence count and five questions in the same order. Exactly one sentence changes across a triple. The variants change a role, wording, place, absence of evidence, tense or assertion status. Several designs include a paraphrase that preserves the answer and another version that should change it. Each design has at least one stable question and one that requires a changed answer. The corpus has 60 texts and 100 family-specific question positions. It does not provide 60 independent worlds.

## Reproduction

Run these commands in this directory with Python 3.11 or later. The validator reads the stored files, checks SHA-256 digests, reconstructs the corpus in memory from the authored examples and confirms that the bytes match. The optional second command regenerates the JSON files. No model dependencies or network access are needed.

```sh
python -B -X utf8 verify.py
python -B -X utf8 build.py
```

The fixed panel digest is `31df602d7aca20cdf404e2463ec575f37dc6eeb75fbbca457b068e9367d377c9`. The other digests are in [sealed.json](sealed.json). The builder contains the complete labels. Run inference only after locking the candidate, scoring protocol and comparison systems. Treat any subsequent changes informed by these examples as development work and reserve new stories for claims about transfer.

## Inference and scoring

Load one passage per conversation and reset all temporary state before the next. Send only its text and each question in order. Let the reader carry its own predicted state between questions. The annotations, family identifiers, design file, labels and categories belong to the scorer. Supplying a reference answer in place of a failed previous answer would hide error propagation.

- **ANSWER** requires the complete set of literal values, exact case and the required sentence set. Order within the sets carries no meaning. Extra people, missing places or unsupported citations fail. A mention, desire, possibility or negation alone does not establish a current residence or an actual journey.
- **UNKNOWN** requires empty values and no cited sentences. Only positive questions are scored here. A denied relationship provides no positive target. A denial that someone travelled with a particular person does not locate them elsewhere. An omitted answer can receive credit without demonstrating that the question was interpreted correctly.
- Evidence numbers start at one and are local to the original passage. A period ends each sentence. A question with a named subject may cite the fact directly. A chain needs all connecting sentences. Resolving an earlier answer entity requires the supporting facts behind that answer. Inheriting only the previous relation with a newly named subject needs just the new subject's evidence. Explicit ownership is required to link an owner to an unnamed pet. Ownership alone gives no location.
- Movement statements give a new residence and an origin when present. A confirmed move supersedes an earlier home. A correction applies to the named person. A workplace, wish, past visit and tentative move remain distinct from home. The reason value is the source clause after “because” without terminal punctuation. Time values retain the full time expression and its original capitalisation.
- Categories are authored descriptors of the skill being tested. A question may involve more than one skill. A category does not determine the action. This panel has no scored clarification or unsupported cases and has a deliberately limited number of ambiguous references.

There are 243 answerable questions and 57 unknowns. The answerable questions use 164 single-sentence proofs, 66 two-sentence proofs and 13 three-sentence proofs. Across 200 comparisons of the second and third variants against the first, 57 should change the value set and 143 should preserve it. These are annotation counts. Actual model results must come from inference.

Report turn accuracy and complete five-turn conversations separately. Include answer coverage, precise supporting evidence and false assertions. For paired changes require that both versions pass. Equal wrong replies cannot demonstrate successful invariance. Resample whole families with all 15 turns together for uncertainty estimates. Small category counts warrant descriptive interpretation.
