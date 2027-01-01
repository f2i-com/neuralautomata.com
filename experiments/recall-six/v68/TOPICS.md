# Recall 6.8 and conversational memory

[Initial reader](chat.mjs) · [Topic rules](topics.mjs) · [Player review](review.mjs) · [Frozen challenge](topic-challenge.mjs) · [Comparison](topic-bench.mjs)

On the 32 older callback pairs, the 6.8 writer with the new reader passed **32 of 32**. On the 96 new supported pairs it passed **77 of 96**. The new follow-up wording exposed a specific weakness. All 32 individual drafts named the requested topic. None asked a question.

## What goes into a reply

Suppose the user says “I like jazz.” and then “Actually, I prefer folk music now.” The reader keeps the two original user spans in order. A question about the previous preference retrieves jazz. A question about the current preference retrieves folk music. Asking about an activity the user tried is a different request from asking what they like.

The reader rebuilds a temporary index from up to 64 recent user turns. Assistant text can appear in the writer history but cannot serve as a source. Explicit topic changes, activities and preferences are tracked separately. The parser handles bounded phrases in English. It can miss other wordings. It does not infer a preference from every mention or a proposed future activity. A first-topic question is withheld when the beginning of the chat is outside the reader window.

On a supported request the writer sees a short fact and the original question, for example

```text
You used to like jazz.
What did I like before?
```

Each retrieved item records the originating turn, statement and character offsets, including the span of the topic itself. The writer can receive up to 48 cue tokens within its 160-token input. If the cue cannot fit, the original question takes priority. Earlier user turns remain available for the source inspector. For a recognised privacy barrier, preceding chat is withheld from the writer on that topic request. This does not delete a transcript or erase previously approved cells.

A supported answer is checked against the source. A requested follow-up needs an appropriate question about that topic. If the draft misses it, the display can supply a checked response while keeping the draft visible. Conversation topics never cause a cell write. The earlier opt-in workspace, path compression, revision checks and display corrections remain available.

## Paired results

The comparison crosses both writers with the original 6.7 reader and the initial 6.8 reader. Each arrow shows the effect of changing the reader with the writer fixed. Both sides of a pair must pass. The final column gives the change in draft success in percentage points with a 95% paired bootstrap interval, using 10,000 resamples of worlds and seed 62905.

| Writer | Test | Draft pairs | Display pairs | Draft change [95% interval] |
|---|---|---:|---:|---:|
| 6.7 | Older callbacks, 32 | 9 → 15 | 16 → 32 | +18.75 [−6.25, 43.75] |
| 6.8 | Older callbacks, 32 | 9 → 32 | 15 → 32 | +71.88 [56.25, 87.50] |
| 6.7 | New supported, 96 | 16 → 47 | 0 → 96 | +32.29 [20.83, 42.71] |
| 6.8 | New supported, 96 | 20 → 77 | 0 → 96 | +59.38 [48.96, 69.79] |
| Both | New unsupported, 64 | 0 → 0 | 64 → 64 | 0 [0, 0] |

The older callback metric checks topical words and question count. For the new supported set the draft must include the entire target phrase, avoid either distractor and ask exactly one question only when requested. A checked display additionally requires verification and exact source and value spans. This helps explain the zero for the previous reader, which produced no qualifying source traces on these new probes. None of these lexical checks measures conversational quality directly.

| New supported group | 6.7 writer with new reader | 6.8 writer with new reader |
|---|---:|---:|
| First activity | 1/16 | 14/16 |
| Immediately preceding activity | 2/16 | 16/16 |
| Current topic after a switch | 15/16 | 15/16 |
| Current preference | 15/16 | 16/16 |
| Prior preference | 14/16 | 16/16 |
| Ask about the first hobby | 0/16 | 0/16 |

All 192 supported turns had exact source traces with the new reader. Including the 64 older callback turns, the display retained **221 of 256** supported 6.8 drafts verbatim and corrected 35. On the first new follow-up, the draft said “You mentioned birdwatching.” The checked reply asked “What got you interested in birdwatching?” Another draft changed “stone carving” to “iron carving”. These outcomes separate retrieval, text generation and checking.

**Neither writer reliably abstained on its own.** Each failed the draft abstention test on all 128 unsupported turns. The four groups cover a withdrawn preference, an explicit request to forget, ambiguous preferences and untrusted statements such as assistant assertions or somebody else’s interests. The display withheld or clarified all of them without verifying an unsupported claim. These are synthetic probes with shared templates and overlapping vocabulary. The study does not establish open-ended reasoning or general language understanding.

## Additional safeguards

[Missing details](missing.mjs) uses a separate narrow rule for an unambiguous current friendship or home-city query. The name must come from the question or a chain of supported links. An incomplete chain can yield “Where does Theo live?” or “Who is Theo’s friend?” with an unverified label. It cannot supply an invented link or authorize storage. The initial reader also removes an erroneous learned closing cue on a short greeting such as “Hey! How’s it going?” when no other instruction takes precedence.

The player includes a [post-study review](review.mjs). Later tests found stale preferences after withdrawals such as “Actually, I don’t like running anymore.” The review withholds these claims, suppresses a direct missing-detail hint if an earlier user message already named the person, and preserves an appropriate follow-up after a preference update misclassified as a goodbye. The direct suppression falls back to the previous unknown response. It does not extract a new fact. A genuine sign-off remains a sign-off.

Replaying all 384 topic cases through the reviewed player with each writer preserved all 768 input sequences, evidence lists and displayed replies. The separate controls cover eight additional withdrawal or comparison cases, a missed explicit city, cold and indirect questions, a preference correction and true farewells. The main results above use the original study reader, so the comparison remains reproducible independently of this follow-up.

## Reproduction

From the site root, use a fresh output directory and the benchmark Python environment. The tests use Node. The comparison uses the packed exports with greedy decoding. The review reuses the recorded drafts. Substitute `cpu` for `cuda:0` if necessary.

```powershell
$v = 'experiments/recall-six/v68'
$out = 'checks/68/topics'
node "$v/topic-challenge.mjs" $out
node "$v/topic-test.mjs"
node "$v/topic-inputs.mjs" $out
node "$v/topic-bench.mjs" $out $v cuda:0
node "$v/topic-review.mjs" $out
```

The 320 new turns were frozen before training. The challenge SHA-256 is `7b9204f7bb722a38f893d19c06e14ef15b64e5e399279a92fe6a9b8bdd1d3e47`. The input set with both reader conditions and the original callback cases has SHA-256 `309fb2f2d8577d4f04d261e639217ad071d248e5220daf302d23d170815dd9b7`. Outputs include the protocol, exact inputs, model and code hashes, separate draft and display traces, paired gains and losses, summary scores and the post-study replay.
