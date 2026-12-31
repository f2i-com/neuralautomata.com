# Following a friend's trail

“Where does Mira’s friend live?” takes two reads. First the Story grid looks up Mira’s friend. If that person is Leo, the [reader](reason.mjs) asks “Where does Leo live?” using the same [guarded recurrent model](../story/reply.mjs) as an ordinary question. The answer shows whose city it found. Each step records the person, field, value, winning cell and search rank.

The planner uses English rules. Only a friend can lead to another person. The final field can be a friend, city, job, instrument, pet or hobby. A question must specify two to four reads. A loop such as Mira → Leo → Mira is valid and ends at the requested depth. A missing link triggers a question for the missing detail. After generation the reader checks the earlier links again in case a correction arrived. Following a path never saves a new fact.

Call `plan(text)` to see the subject and ordered fields, or `await reason(board,text,tick)` to run the lookups. Both return `null` for unsupported questions, including ordinary single reads. Pass those to the existing Story reader. The optional callback lets the app yield during generation.

## Results

| Questions | Direct Story | Story given final subject | Full path with planner |
|---|---:|---:|---:|
| Familiar forms | 0/432 | 432/432 | 432/432 |
| First wording test, after revision | 0/12 | 12/12 | 11/12 |
| Fresh wording test | 0/11 | 11/11 | 8/11 |

The original reader declined every nested prompt. Giving it the correct final person and field removed the need to plan. This isolates the contribution of the grammar and repeated lookups. The neural model writes the last answer. Its weights stay fixed.

The [benchmark](benchmark.mjs) creates 24 seeded worlds of eight people and six fields each. Each person has one friend in a ring. A scripted reviewer approves all 48 statements and the board reloads with no recent chat. Each world has 18 questions starting from Mira, one per depth and field. All 144 paths at each depth matched every expected subject, field, value and final answer. These are repeated forms in small, intact worlds.

Two other agents supplied [question sets](challenge.mjs) without reading the grammar. We ran both on the first world. The first grammar solved **4 of 12**. Reviewing the misses exposed a parsing error with “the friend of Mira’s friend”. Fixing this and allowing more ways to ask about jobs, names and hobbies raised the score to **11 of 12** on the same questions. The original grammar runs first so the initial score is reproducible.

We removed one repeated prompt from the second set after normalising case, apostrophes and final punctuation. The revised reader solved **8 of 11** new questions and declined the other three. Two concerned pets and one asked to name a friend. These small author-written tests give examples of coverage and gaps. Real conversations may vary much more.

## Reproduce

From the project root run `node chains/test.mjs` for corrections, loops, missing facts, invalid prompts and reloads. Run `node chains/benchmark.mjs` to replay and compare all [recorded rows](results.json). Use `--write` only to deliberately replace them.
