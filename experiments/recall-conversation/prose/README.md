# From a paragraph to proposals

[The reader](read.mjs) is a small deterministic English grammar. It returns **drafts for review**. Storage, approval, conflict resolution and sentence generation belong to the surrounding app. The reader cannot decide whether a claim is true.

```js
import {extract, question} from './read.mjs';

const result = extract('Mira lives in Perth and plays the cello. Her hobby is drawing.');
// result.proposals contains city, instrument and hobby with Mira as the subject.
// result.skipped is empty.

const change = extract('Actually, Mira now lives in Darwin.');
// change.proposals[0].correction is true. Approval is still required.

const request = question('What does Mira play?');
// {subject: 'Mira', relation: 'instrument'}
```

## What it understands

| Field | Example statement | Question | Proposed value |
|---|---|---|---|
| City | Nina lives in New York. | Where does Nina live? | New York |
| Job | Nina works as an architect. | What is Nina’s job? | architect |
| Instrument | Nina plays the violin. | Which instrument does Nina play? | violin |
| Pet | Nina has a dog named Max. | What pet does Nina have? | dog |
| Hobby | Nina’s hobby is sketching. | What does Nina do for fun? | sketching |
| Friend | Nina is friends with Tali. | Who is Nina’s friend? | Tali |

Each candidate supplies `subject`, `relation`, `value`, `source` and a Boolean `correction`. Its source is the full sentence as written, with outer whitespace trimmed. A correction flag marks wording such as “Actually”, “now” or “moved to”. The reader keeps conflicting candidates separate, including repeated uses of a field within one paragraph.

A pronoun can continue a clear subject in the same passage. A sentence that names two subjects or introduces a friend leaves no single person for the next pronoun. Changing pronoun forms within a chain, for instance from “he” to “she”, also stops that reading. The grammar never infers gender from a name. It cannot know whom the writer intended in every case. Use explicit names around changes of speaker or topic.

A question is independent of previous messages. It needs a named subject and returns one field request or `null`. The reader never fetches an answer or guesses the subject from a past call.

## Boundaries

- Use capitalised names and cities, up to four words and 48 characters. The job, instrument, pet and hobby lists are finite and visible in the source. This deliberately excludes many real occupations and activities. Pet values describe animal types. “Plays” refers to an instrument on the list. “Enjoys” can imply a hobby when the activity is recognised. Review those interpretations before storing them.
- Prefer short sentences with one current assertion or a simple list. The reader rejects common uncertainty, negation, conditional, reported and past-tense forms. It can miss unfamiliar phrasing. It treats line breaks as sentence boundaries. Quotations, abbreviations, complex time references, plural subjects and mixed languages can confuse its rules.
- If any coordinated part fails, the whole sentence goes into `skipped` and the pronoun context clears. A passage longer than 4,096 characters goes into `skipped` intact, with no proposals. Questions longer than 240 characters return `null`. No candidates are silently truncated by this module.

## Checks

From this folder, run `node test.mjs`. No network or packages are required. [The fixed challenge cases](test.mjs) exercise 15 passages with 32 expected proposals, 32 complete rejections, 12 supported questions and 12 unsupported questions. They also check source attribution and input limits. They were written after the grammar was implemented and passed on first execution. They are author-created regression examples. Use the independent application study to assess performance on separately written language.
