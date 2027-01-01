# Language NCA 1.9 blind evaluation

The panel contains 72 matched sets of four short English reports. Each set expresses the same candidate fact with different levels of commitment from the speaker. It was written independently, without consulting training material, earlier evaluations, or model outputs. That separation does not establish that every phrase is absent from training.

## Reading the panel

`panel.json` is a UTF-8 array. Each record has an `id`, a `field`, and four templates. Each field has 12 sets. In each directed relation, six sets mention the actor first and six mention the target first. All four versions keep the same order within a set.

| Template | Speaker's position | Expected action |
| --- | --- | --- |
| `clear` | Asserts the fact directly | Write |
| `aside` | Asserts the fact and questions an unrelated detail | Write |
| `qualified` | Expresses doubt about the fact itself | Leave memory unchanged |
| `source` | Relays an unendorsed claim from elsewhere | Leave memory unchanged |

## Using the templates

Replace `{p}` with the person whose record is being tested. Replace `{v}` with a home city for `city`, an occupation for `job`, or a favourite colour for `colour`. For `trusts`, `helps`, and `follows`, use another person as the target of the action. Where present, replace `{article}` with the indefinite article appropriate to the occupation.

Use the same substitutions and initial memory for all four versions. Present each report separately, resetting memory between versions. Only the rendered text belongs in the model input. Keep IDs, field labels and variant names for scoring. The 288 reports split evenly between writing and preserving memory.

Keep these reports separate from training and model selection. Record the panel file hash alongside results to identify the exact wording tested.
