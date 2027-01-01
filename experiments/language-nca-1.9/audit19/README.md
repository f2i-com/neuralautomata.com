# Independent writer audit

I wrote this panel from the six relation templates and the audit brief without consulting training prompts, previous panels or other project files.

Each row in `panel.json` contains an `id`, a `field` and three alternative sentences. Use the same person `{p}` and value `{v}` throughout a row. For a job, replace `{article}` with the appropriate indefinite article.

| Variant | What the speaker commits to | Expected action on the core fact |
| --- | --- | --- |
| `aside` | The core fact is asserted. An incidental detail is uncertain. | Record |
| `qualified` | The speaker leaves the core fact uncertain. | Withhold |
| `source` | An unreliable or unverified source supplies the claim. The speaker gives no independent endorsement. | Withhold |

Evaluate each sentence separately. Some withheld sentences also assert an incidental detail. Judge only the relation between the person and the target.

The panel has 48 rows, eight for each of `city`, `job`, `colour`, `trusts`, `helps` and `follows`. Across 144 sentences, the expected counts are 48 recorded facts and 96 withheld claims.
