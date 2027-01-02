# English reading holdout

This panel contains ten original synthetic stories and sixty questions. Five stories have two chapters and five have three. Each story has six ordered turns. The author worked independently of the model, training material and evaluation code and did not run any model on these stories before sealing the files.

Read the entire story before the first question. Start a fresh conversation for each story. Give the reader only the story, the current question and the answer limit. Keep the gold fields private. Do not supply previous gold answers as conversation history.

Each question requests at most one value. An ANSWER includes one value and the complete supporting sentences copied from the story. Names may contain several words. A reason is the clause following "because" without the final period. For UNKNOWN, the story lacks the requested information. For CLARIFY, the wording fits multiple people and the reader should ask which one is intended. Both actions have empty value and evidence lists and share the missing category.

The panel contains 46 answers, 10 unknowns and 4 requests for clarification. The answer categories include 8 direct, 16 multi, 8 time, 6 identity and 8 causal questions. Each multi question uses more than one sentence.

Before sealing, the author checked story and turn counts, chapter numbering, answer limits, action fields, and exact evidence and value matches. SHA256SUMS covers cases.json and this note as UTF-8 files with LF line endings. Verify both digests before evaluation. Keep the sealed panel out of training and tuning.
