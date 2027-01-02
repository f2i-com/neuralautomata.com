# Independent English reading evaluation

I wrote both sets from the task description alone, without viewing the target system, training material, earlier evaluations, predictions or repository files. These are synthetic, manually labeled examples. I reviewed the passages and answer keys together before sealing them. The validation script checks structure and basic evidence consistency. It cannot establish semantic correctness or rule out overlap with unseen materials.

## Design

| File | Families | Passages | Questions per passage | Total turns |
| --- | ---: | ---: | ---: | ---: |
| panel.json | 24 | 96 | 4 | 384 |
| stress.json | 8 | 32 | 4 | 128 |

Each family has four variants, a through d, with identical questions in identical order. The answer set to each question changes at least once across variants. Each passage stands alone. The panel tests role changes, coordinated participants, passive voice, attribution, future intentions and separately established events. Stress cases add nested claims, negation, exclusions, idioms, paired lists, pronouns and changes in word order.

## Reading rules

- **actual** asks who helped a given person. **recipient** asks whom a given person helped. Both require a completed event established by the narrator. A statement inside a report or quotation alone is insufficient, even if several people repeat it.
- **speaker** asks who made a specified assertion. For a nested assertion, identify the speaker of the full claim. **actor_report** asks which helpers a named speaker identified for the specified recipient in the relevant statement. Joint speakers each make the claim. Resolve first-person references to the speaker.
- **offer** and **plan** each require evidence of that particular action. Offering, planning and completing an action are separate events. Do not infer any one solely from another.
- Return every supported named participant in the requested role. Compare names as sets. The key generally follows the order of the relevant mentions. An exclusion removes a participant, and “respectively” pairs the two lists in order.
- **UNKNOWN** means the passage provides no positive answer to the question. It includes cases with only denials. Both arrays are empty. **ANSWER** requires names and one-based sentence numbers. Cite the smallest set of sentences needed for all names, including a sentence that identifies a referent or group when necessary. No evidence carries over between passages.

## Verification

Run `python validate.py` from this directory with Python 3. It validates both arrays and verifies the SHA-256 hashes of the data, this note and the validator. The initial `--seal` operation creates the manifest once and refuses to overwrite it. Hashes cover file bytes, including line endings.
