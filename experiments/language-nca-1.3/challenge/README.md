# Independent English recall challenge

The two JSON arrays are fixed evaluation sets. I wrote the questions from a field specification in isolation from the training examples, source code, and model outputs. I used a different English frame for each positive item, assigned first names and link sequences, checked the resulting language and labels, and shuffled the records. IDs are opaque. All 180 names occur once across the two sets.

## Scoring

Register the named starting person in the test world before asking the question. Pass only the question to the language system. Keep the other keys for the evaluator. Compare the predicted start and ordered field sequence directly, and separately compare the answer with the result of walking that path in the test world. Score unsupported requests by whether the system declines to answer.

The 144 entries in `panel.json` have 24 questions at each depth from one through six. Depth includes the terminal read. Every depth contains four examples apiece ending in `trusts`, `follows`, `helps`, `city`, `job`, and `colour`. Only the three links can occur before the terminal read. Each link points from the actor to its object even in passive wording.

I marked intermediate reads by their positions in the intended path during composition. For `reorder`, reading just those verbs from left to right gives a different sequence of field names from the path. Repeated verbs that leave the sequence unchanged do not count. Terminal wording is excluded from this test. There are 15, 15, 16 and 17 such cases at depths three through six respectively. All remaining items are marked `other`. The panel includes indirect questions, reported speech, pronouns, passive clauses, embedded descriptions, and both British and American spelling.

The 36 requests in `unsupported.json` cover six examples each of negation, history, absent attributes, absent relations, hypotheticals or predictions, and explanations. A request for a direct reverse lookup is outside this negative set.

## Limits

Each world is assumed to provide a single value per field. Home city, occupation, and preferred colour denote the recorded attributes. Ordinals and words such as “another” identify positions in the description. A cycle in a world can make two positions refer to the same entity. Distinct paths can also yield the same answer, so answer accuracy alone can conceal a parsing error.

Questions are constructed English, with some deliberately dense nesting. Pronouns refer to the person just identified unless explicitly qualified. The sample measures these constructions under the stated schema. It cannot establish coverage of unrestricted English. Reuse after tuning on these records should be described as development evaluation.
