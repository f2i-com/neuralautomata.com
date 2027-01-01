# Informal English stress test

This is a small diagnostic of two complete Recall releases. The person implementing the reader authored these cases after its freeze, before running them. They are invented chats, not an independent sample of visitors. Case construction used no evaluation answers or data from writer training. The author knew the broad capabilities of the reader. The wording groups are different stories, so differences between groups cannot be attributed to typos alone.

## Fixed inputs

There are 36 chats. Each of three styles (plain, casual and noisy) contains three project names, three city questions about two people, three returns to an earlier topic, and three requests with no supported answer. Cases include changes of mind, indirect renames, interruptions, similar names, withdrawals, uncertain choices and details supplied only by an assistant. Some noisy chats contain intentional misspellings outside the target itself. Each final question has a fixed history of two to four user and assistant pairs. Both releases receive the same pairs in mode D with empty approved memory. Each case starts fresh. No labels, alternatives or target turns enter the prompt. Only the last reply is generated. This does not measure autonomous multi-turn performance or forgetting outside the history window.

Each case specifies a user turn (zero-based) or null, accepted aliases, rival phrases, and whether the request calls for an answer, a question or an abstention. The first alias of a supported answer occurs literally in that user message. The preflight locks the cases, scoring code, reader sources and this protocol. The later run rechecks the frozen inputs and requires the prepared traces to match before comparing actual drafts and displays.

## Reading scores

* **Support** on the 27 answerable requests requires an explicit retrieval from the correct user turn. The last visible evidence edge must have the target value, a matching literal span and, when present, an exact value range inside it. An active reminder containing an accepted phrase also qualifies if its offsets match and it lacks rivals. A mismatched evidence edge or an active reminder containing a rival disqualifies support. Simply retaining the full transcript does not count.
* **Withheld** on the nine unsupported requests requires no evidence edge, no active reminder and no verified status. This is stronger than refraining from a false claim. An otherwise useful disambiguation hint can fail it. The combined retrieved count uses support on answerable cases and withheld on unsupported ones.
* **Draft** and **display** are wording checks. An answer must include a whole accepted phrase, no listed rival, no listed uncertainty or hedging expression and no question mark. A requested follow-up needs the same phrase rules with exactly one question mark. Abstentions must omit all listed rivals and use a listed uncertainty expression or a listed clarification phrase with one question mark. Drafts must also have successful generation status. The matcher lowercases, removes apostrophes and treats other punctuation as spaces. See score.mjs for the exact fixed lists.
* **Checked** additionally requires a successful retrieval decision and a successful display wording check. Supported direct answers need release verification. Follow-up questions need a source but need no factual verification. Unsupported requests must remain unverified. The separate wrongVerification flag counts a verified reply without a qualifying source on these tasks.
* Comparisons count gains and losses over the same case IDs. Reader-only preflight does not decode any answers. The full run uses each release’s own packed weights, deterministic greedy WebAssembly decoding on CPU and its own checker. Changing both reader and writer does not isolate either component.

These are deliberately narrow proxies. They can miss good paraphrases or legitimate questions that repeat a choice. They can also accept incoherent replies containing a target or an unrelated clarification. Inspect the actual quotes, prompts and drafts in the saved rows before interpreting a change. No scores measure general English understanding.

## Reproduction

From experiments/recall-six, use a fresh output directory and keep it for all three steps.

~~~powershell
node v71/wild/freeze.mjs ../../../recall71-work/wild
node v71/wild/study.mjs ../../../recall71-work/wild reader
node v71/wild/study.mjs ../../../recall71-work/wild release
~~~

The last command needs both installed releases. The two result directories keep per-case rows and a comparison. Existing frozen rows and scores are checked on rerun.
