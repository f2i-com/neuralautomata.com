# Language NCA 1.0 data and language evaluation

The [preparation code](lnca/corpus.py) uses [Salesforce WikiText-103 raw v1](https://huggingface.co/datasets/Salesforce/wikitext/tree/b08601e04326c79dfdd32d625aee71d232d685c3/wikitext-103-raw-v1). The [manifest](data/provenance.json) pins revision `b08601e04326c79dfdd32d625aee71d232d685c3`, all four Parquet URLs and SHA-256 digests, the dataset card hash, loader versions, tokenizer training IDs, split counts and output checksums.

## Text and attribution

The original text comes from Wikipedia contributors. WikiText was assembled by Stephen Merity, Caiming Xiong, James Bradbury and Richard Socher. See [Pointer Sentinel Mixture Models](https://arxiv.org/abs/1609.07843). The [pinned card](https://huggingface.co/datasets/Salesforce/wikitext/blob/b08601e04326c79dfdd32d625aee71d232d685c3/README.md) names CC BY-SA 3.0 and GFDL in its metadata and CC BY-SA 4.0 in its prose. Both declarations are recorded. The project keeps the downloaded articles, transformed views, offsets, replacement lists and candidate claims out of the repository and web build.

## Prepare or check the data

Run from the experiment directory. PowerShell and POSIX shells accept these commands. This run used Python 3.11, PyArrow 22.0.0 and Tokenizers 0.22.2.

~~~sh
python -B -m unittest discover -s tests -p test_corpus.py
python -B -m lnca prepare --dataset wikitext-103
python -B -m lnca.corpus --cache-view swapped --seed 11 --workers 4
python -B -c "from lnca.corpus import verify; print(verify()['splits'])"
~~~

The first command uses synthetic [fixtures](fixtures/wiki.json), a temporary tokenizer and a deliberately corrupted shard. It needs no corpus or network. For an offline build with the original four pinned files, put the files directly in a directory, then run `python -B -c "from lnca.corpus import prepare; prepare(local='D:/datasets/wikitext-103-raw-v1')"` with the appropriate directory. An intact local cache also avoids all network requests. A damaged file raises an error. A clean preparation takes place in an empty `data/cache/` directory. The optional cache command materialises one transformed training view. The same keyed transform runs on demand for other seeds and epochs.

## Reconstruction and filtering

The loader reads shards in filename order. A row enclosed in a single pair of equals signs starts an article. Spaced and unspaced nested headings remain inside their current article. Concatenation preserves the original strings, case, punctuation and line endings. Rows containing empty strings add no bytes. The initial empty row of each split is skipped. A malformed article is quarantined. Each indexed article carries a split-local zero-based start row, exclusive end row, UTF-8 byte start and length, whitespace word count and checksum.

The overlap filter checks the two evaluation splits against one another and compares training rows with both. A candidate must contain at least twelve whitespace-separated words. The exact check folds case and whitespace. The near-duplicate check looks for a shared initial, middle or final three-word sequence and then requires a word-level SequenceMatcher ratio of at least 0.90. The first match excludes the whole training article. It never removes an evaluation article. A shifted window or a shorter quotation may escape this filter. Template text can also exclude an otherwise distinct article.

The [quarantine log](data/quarantine.json) contains 82 exact and 94 near matches in 176 training articles. No malformed articles or validation–test overlaps were detected under these rules.

| Original split | Retained articles | Whitespace words | BPE IDs | Shards |
|---|---:|---:|---:|---:|
| Train | 29,268 | 100,846,964 | 155,442,987 | 58 |
| Validation | 60 | 213,886 | 327,987 | 1 |
| Test | 62 | 241,211 | 373,248 | 1 |

Token counts refer to one pass over each retained split. The published WikiText word count follows a different convention. The byte-level BPE was fitted on the first 256 eligible articles in the deterministic seed-11 training shuffle, containing 871,361 whitespace words. The fit is common to all sizes and arms. The 280,609-byte tokenizer has 4,096 entries including 128 reserved IDs. Rebuilding locally reproduced its SHA-256 digest. Literal control-like strings, emoji, diacritics, multilingual names and numbers round-trip through the surface tokenizer. The separate semantic interface uses lowercased words and explicit local IDs.

Each raw shard holds little-endian uint16 IDs and a one-byte-per-token eligibility mask. A zero on the first token prevents taking a previous article as context. The training loader gives each first token an explicit BOS input instead, so supervised training can count that first prediction too. A 512-target block elsewhere in the same article begins with the immediate previous token. The raw and transformed data loaders return individual articles. To audit an example locally, use `trace_span(article_id, start_token, stop_token, arm, seed, epoch)` in [lnca.corpus](lnca/corpus.py). It reconstructs the transformed substring, covering original code points and article row range. Partial tokens inside a replaced name map to the full original mention.

## Perturbations and weak supervision

The swapped surface transform independently rotates two hand-curated given-name groups, 27 city names and 12 organisation abbreviations. It also shifts recognised four-digit years from 1500 through 2099 by one common multiple of four, and integers from 2 through 999 before a short list of plural units by one common positive offset. Repeated mentions keep their assignments in one story. The deterministic key includes article ID, seed and epoch. This changes common names while preserving many ordinary verb and agreement cues.

The [seed-11 epoch-zero view](data/train-swapped-11-0-wiki-v1.json) contains 155,860,672 tokens with 1,583,934 edits across 28,472 articles. That is 417,685 more tokens than the same raw articles. Equal token budgets can therefore cover slightly different final passages. The view cache checks every shard digest and compares sampled IDs to fresh single-document encodings.

| Phase-one budget, seed 11 | Raw articles reached | Swapped articles reached | Whole articles shared |
|---|---:|---:|---:|
| 2,097,152 tokens | 398 | 397 | 396 |
| 64,000,000 tokens | 11,974 | 11,939 | 11,938 |

These prefixes use the same article permutation with no repeated tokens from a second epoch. Each arm stops partway through its final article. The different exposures limit any claim that a score difference comes only from changing entities.

This deliberately limited lexicon can miss unfamiliar entities, misclassify proper nouns and alter numbers that happen to look like years. It does not resolve full names or coordinate related quantities and dates with a calendar. The syntax diagnostic additionally substitutes selected nouns, regular verbs, adjectives and adverbs within manually assigned groups, carrying regular endings through. It leaves much of the original vocabulary intact. In the three synthetic fixtures, repeated names and cities stay aligned, two dates remain twelve years apart, and the syntax diagnostic preserves plural endings while producing odd combinations such as “joined Toronto”. These are implementation checks only.

The local `data/cache/weak.json` records up to 512 training-only candidate spans from a six-predicate lexical matcher. These low-confidence candidates are reserved for inspection. Every 51st candidate was inspected, starting at zero. Cases 51 and 102 illustrate truncated multiword names. They are excluded from the generated gold event tasks and the independent scorer. No accuracy estimate is inferred from this inspection.

## Language scoring

The [protocol](eval/language_protocol.json) specifies the prompts, balanced alternatives, splits and bootstrap unit. The [CPU scorer](eval/language.py) loads a saved phase-one checkpoint with the same tokenizer and corpus checksums. It disables cellular reads and uses a fresh context for every nonempty line. Every raw validation token, including whitespace, contributes to the causal log loss. The 512-target blocks use at most the preceding token from the prior block of that same line. This differs from training on whole articles. Perplexity is the exponential of the mean natural-log loss. The separate test option uses the original test text and is excluded from model selection.

~~~sh
python -B -m eval.language pilot-1M-raw-11-base pilot-1M-swapped-11-base
python -B -m eval.language_pairs
~~~

Without run IDs the first command evaluates all available non-smoke phase-one checkpoints. Specify `--phase 4` for post-dialogue weights or `--split test` for a separately labelled test run. Each [run report](results/language/) contains per-article losses, all sentence-pair scores and the offsets and scores of the city probes. The [paired report](results/language/paired.json) contrasts swapped and raw checkpoints of the same size, seed and budget. Its 95% intervals use 10,000 resamples of whole articles for perplexity or whole lexical frames for grammar, with seed 12311. They describe variation over the scored examples. They do not estimate uncertainty over training seeds.

The 96 original grammatical pairs form 12 lexical frames with eight contrasts each. A higher whole-sentence probability for the grammatical alternative earns one point, a tie earns half. The four equally weighted families are direct subject agreement, agreement across an opposite-number noun, reflexive binding and simple past tense. The same verb and pronoun alternatives reverse correctness between paired prompts. The twelve invented probe names were checked against retained training text. One spelling occurs inside a longer word. No standalone match was found. A fixed preference for one form can achieve half credit without sensitivity to the context.

The city diagnostic compares the conditional probability of the original city and the deterministic reassignment after the same 48-character prefix. It uses only in-budget articles and equal token-length alternatives. There are 22 eligible probes for the seed-11 pilots. City frequency, world knowledge and accidental textual cues remain confounded. A preference on this small test does not establish memorisation, a successful memory write or the ability to discuss a new fact.

## A separate prior-writer experiment

The [Recall 7.1 probe](eval/writer.py) needs the full repository with the archived Recall 7.1 binary, tokenizer and earlier Python decoders. Run `python -I -B -X utf8 eval/writer.py` from this directory. Isolated mode separates the prior writer’s Python modules from this experiment’s evaluator. The archive’s 249,073,920-parameter writer occupies 62,546,944 bytes in its packed ternary format. The CPU decoder expands the stored weights for inference. It uses its own tokenizer, prior training and prompt format. It receives no Language NCA weights, external store, grid, reminders or app-level response checker.

Each of eight name pairs has a Perth and a Hobart branch. The model sees the question alone, the current statement before the question, or an outdated statement followed by a correction. Input history is identical across candidate completions of the same question. Each pair of alternatives names the same person. The preferred candidate has lower total teacher-forced negative log likelihood including the end marker. The city spellings have different token lengths, so each city serves as the target once per pair. A strict win requires both directions. Exactness requires every target token to be the model’s top choice conditioned on the earlier target tokens. This checks exact greedy reproduction of one prescribed sentence and penalises paraphrases.

| Prior writer input | Preferred correct candidate | Both directions correct | Exact target |
|---|---:|---:|---:|
| Question alone | 8/16 | 0/8 | 0/16 |
| Current statement visible | 16/16 | 8/8 | 0/16 |
| Obsolete statement and correction visible | 16/16 | 8/8 | 0/16 |

The [individual scores and drafts](results/writer.json) illustrate the gap between scoring and producing a sentence. With the current statement visible, the writer preferred “Alice lives in Perth.” but generated “I don’t know.” Changing the city to Hobart changed the draft to “Lance trusts live in Hobart.” Only those two drafts were decoded freely, with a fresh cache and a 24-token limit. This probe measures how a prior writer responds to visible evidence. Its success at ranking two choices gives no evidence of retaining facts once the transcript is removed.
