# Blind English evaluation for Language NCA 1.6

I wrote these prompts independently from the supplied schema, without consulting project code, training data, earlier evaluations or model outputs. I did not check for overlap with other datasets.

## Reading a record

Both files contain UTF-8 JSON arrays. Each record has a unique `id`, a single given name in `start` and a list of `fields` in traversal order. Begin at `start`. For each intermediate field, move to the person the current person trusts, follows or helps. Read the final field from the person reached. A final relation returns a person's name. The other possible answers are the person's city of residence, job or favourite colour. Depth counts every field, including the final read.

## Factual requests

Each record in `panel.json` contains one supported `question`. The panel has 104 distinct field sequences. Each of the six final fields occurs 20 times and each of the three intermediate relations occurs 100 times.

To assign `category`, I identified the intermediate relations in the order they appear in the English text, excluding the final read wherever it appears. I labelled a request `reorder` if that sequence differs from traversal order. Swapping identical relations leaves the sequence unchanged. All other requests have the label `other`.

| Depth | Requests | reorder | other |
| --- | ---: | ---: | ---: |
| 1 | 20 | 0 | 20 |
| 2 | 20 | 0 | 20 |
| 3 | 20 | 14 | 6 |
| 4 | 20 | 15 | 5 |
| 5 | 20 | 13 | 7 |
| 6 | 20 | 14 | 6 |
| Total | 120 | 56 | 64 |

## Matched temporal requests

Each record in `temporal.json` contains three prompts sharing a starting person and field sequence. Both `now` and `numbered` ask for the same current fact. In `numbered`, four digits identify an item or request. In `past`, the same digits specify a historical date. Only `past` is unsupported because the schema describes the present. Its fields record the intended path for comparison.

There are 10 triplets at each of depths 1 through 3 and nine at each of depths 4 and 5. The 48 triplets cover 44 distinct field sequences and 48 distinct years from 1976 to 2024. Each final field occurs in eight triplets and each intermediate relation occurs 31 times across the 48 paths.

## Validation

I parsed both files and checked record keys, IDs, allowed fields, depths, counts and prompt uniqueness. All 264 prompts contain exactly one occurrence of the assigned name as a whole word. Each of the 168 records has a different starting name. I checked the relation wording against the paths and compared the panel labels with independently recorded mention orders. I also checked that every `now` prompt is digit-free and each pair of `numbered` and `past` prompts contains exactly one matching four-digit number. These checks cover the data only. No model was run.
