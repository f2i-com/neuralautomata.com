# Independent English reading panel

This synthetic exercise is **model-authored** and **not human-rated**. An authoring agent received the task and label definitions and wrote the stories and questions independently, without consulting the implementation, training data, other panels or model predictions. The characters, events and settings are fictional. No manual human review or check for overlap with training data has been performed.

The panel contains 50 stories with 251 sentences and 332 question turns. Each story has 3 to 8 sentences and 5 to 9 questions. The labels cover 14 relations. There are 250 ANSWER, 40 UNKNOWN, 33 UNSUPPORTED and 9 CLARIFY turns.

## Evaluation

Keep the panel separate from training and tuning. Start a fresh conversation for each story. Supply its text and then one question at a time in order. Keep the system's own dialogue history between questions. Withhold the answer annotations from the system. If the results guide development, document that use and reserve a fresh panel for any new held-out claim.

## Annotation conventions

Each JSON record contains an id, a story in text and an ordered list of turns. Each turn has a question, action, subject, relation, value and sentences. The subject names the entity whose attribute is requested, including the resolved target of a follow-up. A subject may be empty when no single entity is identified.

- **ANSWER** gives a literal, case-sensitive span from the story. An object or location generally uses its name or noun phrase without the article. Ages are digit strings. Move reasons retain the phrasing in the story.
- **UNKNOWN** means the question has an identifiable subject and an in-scope relation, but the story does not give the requested fact.
- **UNSUPPORTED** means the request falls outside the relation inventory, even if the story contains the information. The relation is empty.
- **CLARIFY** means the question has a supported relation but does not say which plausible subject it concerns. The subject is empty.

Only ANSWER turns have a nonempty value and evidence. Sentence numbers start at 1 in each story. Split the text at periods. Evidence identifies supporting facts and, where needed, antecedents or links across sentences. Dialogue can supply the target of a follow-up. For a question that explicitly asks about someone identified through another fact, evidence includes that link. Trust is directional. A chain of trust does not imply a direct relationship.

The relation `origin` denotes the previous home. A completed move can establish a present home. A possible move does not establish a change of residence. A planned visit and an actual visit are separate facts. When an attribute changes, an unqualified question asks for its current value.
