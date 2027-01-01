# Learning when to read

## Scope

The [reader](reader17.py) takes an English question and a registry of names. It returns a starting slot, an ordered sequence of fields and an optional four-digit year. Its inputs exclude reports, ground-truth dates, plans and answers. A missing year requests the latest state. In the lab, a question contains at most 80 tokens and requires at most six reads. All reads in a question share one cutoff.

The base 1M-class decoder and the statement interpreter are inherited. Each token has two sets of 96 decoder features and 256 spelling features. Names use registry slots. Decimal tokens outside the registry are replaced with the same vector before either number classification or field interpretation. Its first coordinate is 6 and the rest are zero. This removes the digit dependence that previously survived in the field reader.

## Three trainable components

| Component | Parameters | Function |
|---|---:|---|
| Number selector | 25,217 | Estimate whether each number indicates a year |
| Word roles | 137,297 | Mark relation words, noun boundaries and the final operation |
| Support | 37,825 | Decide whether to release a structurally valid plan |

The [selector](train17.py) projects the four preceding and three following tokens to 32 features each with shared weights. A 48-unit hidden layer combines these features, with zeros at missing positions. The central digits are excluded. A sigmoid score of at least 0.5 selects a year. Code copies that token as a value. A selected token must consist of four ASCII digits starting with a nonzero digit. Multiple selected years or invalid selected dates block execution. An identifier consumes no read.

The [role head](roles15.py) starts at the 1.6 weights, with context extending four tokens each way and a global summary. It also receives three indicators relative to the starting name. The inherited [pair comparator and ranker](policy14.py) order operations. A plan requires one named starting point, one terminal operation in last place and no more than the permitted number of reads.

The [support head](gate16.py) starts at the 1.6 masked weights and sees seven-token contexts. Year tokens receive a different shared vector with coordinate one set to 6 in zero-based indexing. During training this feature comes from generated labels. At inference it comes from the selector. The classifier vetoes a plan below 0.5. The selector and support scores have no calibration guarantee.

## Supervision

[The generator](wording17.py) draws identifiers and years from the same 17 values. Within a generated example the two values differ. Placement varies across labels, dates, lead-in phrases and final requests. The generator combines previous short grammars with active, passive and nested wording and synthetic changes of tense. It also replays undated support examples from older work. Some generated questions contain awkward phrasing or ambiguous references.

Each seed uses 76,800 role rows and 76,800 support rows. The selector learns from the numeric occurrences in that same support stream. Seed 11 has 67,916 occurrences, 31,728 labelled as years. Role supervision spans zero to five reads. The inherited lexical weights have their own earlier training history.

The first development model accepted “Where did Orla live?” without a year. We revised the training mix to include past questions with and without an explicit time, including those with just an identifier. Both the support and number heads were retrained before sealing the reader. Published prompts and lab examples are development data.

For each of three seeds, the nine fits in total use 800 AdamW steps, weight decay 0.01, a gradient norm limit of 1 and a cosine schedule ending at 0.00008. Initial rates are 0.00043 for roles, 0.003 for selection and 0.00075 for support. Roles use token cross entropy plus a terminal selection loss weighted by 0.035. Selection and support use binary cross entropy. The [protocol](protocol.json) retains seed 11 and both 0.5 thresholds. The [manifest](freeze.json) pins the inputs used for the primary evaluation.

## What history means

[The timeline](history17.py) stores events with an effective year, operation, source, person, field and value. A query for year Y includes all dated events through the end of Y. An undated report participates only in the latest state and ranks after dated reports. Replay is chronological, with arrival order breaking ties for a given year. A correction can arrive later with an earlier effective date. This reconstructs what the records now say about the past. It does not reconstruct which records had arrived by a past date.

A correction replaces one source’s report at the same address. A retraction clears it. Other sources retain their own reports. Disagreement gives *Conflict* and an empty address gives *Unknown*. Either result terminates a chain. The Python session supports dated writes, corrections and retractions. The [browser](viewer/history.js) replays structured writes, with controls for edits, omitted links and disagreements.

Each eligible event generates a seven-tick pulse in a 4×4 plane for its source, person and field. The [grid](lnca/cells.py) reads from the opposite corner. The event log, sort, date filtering, program execution, source comparison and answer formatting are explicit code. Historical reads reconstruct a fresh grid, so cost grows with log length. No neural component needs to store a timeline inside a single cell.

## Evaluation design

The [scorer](eval/score.py) builds one random world for each of 64 groups. It assigns the starting name to a random slot and builds independent old and current paths with the same sequence of fields. Multi-read worlds switch the first relationship after the requested year. One-read worlds update the terminal value. Four distinct possible answers ensure the old state, the latest state and both corrective edits can be distinguished. Reports arrive shuffled. Reference paths are constructed directly from the intended routes.

The original log, a correction to the old terminal and an independent later write to the current terminal are scored separately. A strict success requires the exact year or latest marker, start, fields and every trace on all three logs. An exact store checks cellular execution. The [JavaScript comparison](eval/browser17.cjs) receives just the questions, registries and reports. Its 512 plans and 768 grid traces agreed with Python. The largest difference in neural scores was below 0.000002.

| Reader or intervention | Current | ID | Year | Year and ID | All four |
|---|---:|---:|---:|---:|---:|
| Seed 11, selected | 63 | 49 | 53 | 47 | 41 |
| Seed 23 | 63 | 49 | 54 | 49 | 43 |
| Seed 47 | 63 | 50 | 52 | 48 | 41 |
| Always choose first number | 63 | 0 | 53 | 20 | 0 |
| Always choose last number | 63 | 0 | 53 | 27 | 0 |
| Always read latest | 63 | 50 | 0 | 0 | 0 |
| Supply the correct time after planning | 63 | 50 | 53 | 47 | 41 |
| Release all structurally valid candidates | 63 | 57 | 55 | 56 | 50 |

Each column has 64 trials. Time interventions hold the released plan fixed, including any veto. They cannot rescue earlier refusals caused by number classification. The final row bypasses both the support and date-validity checks. Every question on this panel has a legitimate answer, so this control cannot measure the cost of releasing unsupported plans. See [older negatives](LEGACY.md) for that separate risk.

The reader selected the expected time on 62 numbered current, 61 historical and 61 combined prompts. Correct time alone gives no credit. The independent panel includes 16 groups at each of one to four reads. Question groups provide the resampling units for the 10,000-draw paired bootstrap on current questions. Its interval excludes variation across authors, seeds and task distributions. The [date-shift diagnostic](eval/shifts17.py) was added after primary scoring and uses the same groups.
