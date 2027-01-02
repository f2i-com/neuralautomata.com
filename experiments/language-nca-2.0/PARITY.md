# Language NCA 2.0 export replay

All 12 exports agreed with their corresponding PyTorch FP32 checkpoint on the final action, answer IDs, source spans and validated text for all 50 turns. Accuracy changed by 0 percentage points at both quantisation levels in this replay. The checkpoints themselves still made mistakes.

These are public regression stories. They include Sarah and Midnight, Orla and Vera, location edits, an omitted journey, pronoun clarification, modality, Unicode offsets, conflict and three-step retrieval. The 16 dialogues share passages and questions. They do not measure generalisation or establish that quantisation preserves results on other inputs.

## Answer checks

Both the PyTorch and WebAssembly paths apply the current [presentation safeguard](viewer/presentation.js) after the graph selects an answer. A location alone may establish where a pet stayed without establishing where it lives. The viewer uses a location-specific template in that case. When the reader disagrees with the question interpretation, the viewer explains that it could not verify the meaning of the question. Both checks change the wording while preserving the underlying action, evidence and decoder frame.

| Model | FP32 correct | INT8 correct | INT4 correct | Final action disagreements, all exports | Validated text disagreements, all exports |
|---|---:|---:|---:|---:|---:|
| 5M | 49/50 | 49/50 | 49/50 | 0/150 | 0/150 |
| 10M | 48/50 | 48/50 | 48/50 | 0/150 | 0/150 |
| 25M | 48/50 | 48/50 | 48/50 | 0/150 | 0/150 |
| 50M | 46/50 | 46/50 | 46/50 | 0/150 | 0/150 |

Correctness requires the expected action and exact value. Every factual answer must also pass the viewer’s evidence validator. Parity compares each export against its own seed-11 FP32 reference, including ordered subject, answer entity and evidence IDs, sentence and mention offsets in Unicode code points, relation, candidates, template and validated text. Scalar answers such as cities have no separate entity ID, so the check also compares their literal value.

All four sizes missed “Who works there?” after a question about Cora’s home in Lisbon. All except 5M also missed “And before that?” about Cora’s previous home. The 50M model failed both versions of “Why did Sarah move?” despite an explicit reason. Each of these failures returned unknown and displayed an explanation about the question interpretation. All 12 exports used the location-only template and answered “Midnight stayed in Maitland.” on the stayed-behind variant. Including every type of fallback, each 5M export used a fallback on 5 of 50 turns. The 10M and 25M exports used 6 each, and the 50M exports used 8 each.

The decoder and graph can disagree. On the conflicting claims about Vera’s home, 5M FP32 decoded a clarification about age. INT4 decoded an answer about residence without a value. Both triggered the template fallback and asked the user to choose between Sydney and Hobart. This was the only raw decoder frame that changed across precisions.

## Numerical checks

The reference uses the CPU PyTorch model loaded from `final.pt` in evaluation mode. Every FP32 export tensor matched that checkpoint exactly. The Python tokenizer and model independently computed the exposed predictions for the possible calls in these stories. The graph, evidence checks and surface rendering were shared between paths. Both used deterministic, greedy two-token decoding. The executable replay uses the unmodified viewer network and WebAssembly kernel in Node. It memoises repeated calls to the same stateless neural operation while preserving every dialogue turn.

For each export the replay exercised 26 unique sentence windows, 27 contextual questions, 33 proof checks and 16 decoder inputs. The numerical comparison covers 987 probabilities per export across relation confidence, support and relation types. It also checks discrete relation, action and reference decisions, token tags and decoder IDs. Hidden states and unexposed logits are outside this comparison.

| Model | Largest FP32 probability error | Largest INT8 drift from FP32 | Largest INT4 drift from FP32 | Raw action changes, INT8 / INT4 |
|---|---:|---:|---:|---:|
| 5M | 5.94 × 10⁻⁷ | 0.03774 | 0.78276 | 1 / 1 |
| 10M | 4.32 × 10⁻⁷ | 0.00778 | 0.19563 | 1 / 2 |
| 25M | 9.76 × 10⁻⁷ | 0.00920 | 0.17353 | 0 / 0 |
| 50M | 7.55 × 10⁻⁷ | 0.00899 | 0.16096 | 0 / 5 |

Raw action changes count predictions on 53 distinct sentence and question inputs per export. The final decision also incorporates typed evidence and application rules. Large differences in intermediate confidence can coexist with identical final replies.

To isolate runtime errors from quantisation, a second comparison uses PyTorch with the exact packed weights independently expanded by `reading.export.unpack`. The tolerance is absolute 0.0001 with zero relative tolerance. All 11,844 matched probabilities were within tolerance, with a maximum error below 0.00000179. No discrete label, tag or decoder ID differed when the two runtimes used matching weights. This tolerance does not bound quantisation drift.

## Delivery and memory costs

All table entries are decimal MB, rounded to three places. The [saved measurements](results/parity.json) retain integer bytes, hashes, all reference replies and the per-export differences.

| Size | Format | Packed | Online files | Offline HTML | WASM arena |
|---|---|---:|---:|---:|---:|
| 5M | FP32 | 19.991 | 20.228 | 26.934 | 27.787 |
| 5M | INT8 | 5.217 | 5.454 | 7.236 | 27.787 |
| 5M | INT4 | 2.741 | 2.978 | 3.933 | 27.787 |
| 10M | FP32 | 40.045 | 40.282 | 53.673 | 51.184 |
| 10M | INT8 | 10.261 | 10.499 | 13.961 | 51.184 |
| 10M | INT4 | 5.279 | 5.516 | 7.318 | 51.184 |
| 25M | FP32 | 100.133 | 100.371 | 133.790 | 117.899 |
| 25M | INT8 | 25.345 | 25.582 | 34.072 | 117.899 |
| 25M | INT4 | 12.853 | 13.090 | 17.416 | 117.899 |
| 50M | FP32 | 199.920 | 200.157 | 266.839 | 225.182 |
| 50M | INT8 | 50.360 | 50.597 | 67.425 | 225.182 |
| 50M | INT4 | 25.396 | 25.633 | 34.141 | 225.182 |

Packed bytes include the model header, embedded vocabulary, quantised weights, per-row FP32 scales and any unquantised tensors. Online files add 237,283 bytes of application code, presentation safeguards, worker, kernel, XDB adapter, styles, fonts and icon. These are uncompressed asset sizes, before HTTP headers, compression or caching. Each offline HTML size comes from constructing the exact single-model file with `reading.pack.assemble`, including base64 data and licence notices.

The WASM column measures allocated linear memory. The loader expands every precision into FP32, so smaller downloads save no space in this arena. The JSON report also breaks out expanded weights, position tables and the activation buffers reserved by the viewer allocator. No key/value cache persists between requests. Total browser memory also includes JavaScript, the input buffer, DOM, and temporary allocations during decoding.

On the first Sarah story the UTF-8 passage occupied 198 bytes. The parsed document serialised to 6,213 bytes, including 4,082 bytes of facts, 157 bytes of entities and 246 bytes of events. The separate dialogue state after eight turns took 491 bytes with 5M INT8. One simulated approval in an isolated, in-memory XDB instance produced a 444-byte event and a 771-byte database image. These are serialised sizes. They exclude object overhead in a running JavaScript engine.

## Reproduction

From the experiment directory with trained seed-11 checkpoints and vocabulary present, run

```sh
python -m reading.export --all-sizes --precision fp32 int8 int4
python -m reading.parity
```

[The fixtures](viewer/parity.cjs) carry the expected answers separately from the text and questions sent to the reader. [The runner](reading/parity.py) checks export hashes and writes [the results](results/parity.json). The saved run used Node 24.19.0 and PyTorch 2.11.0 on CPU. The 50-turn replay reads neither the test split nor the independent challenge. Browser timing and device tests are separate measurements.

## Original action-based test before the display correction

The following frozen diagnostic scored structured decisions before the display safeguard was introduced. Its text comparisons refer to the original renderer. It does not measure whether a displayed sentence overstated the source. A separate rescore of stored traces addresses that question.

After development selection, the [deployment diagnostic](reading/deployment.py) unpacked the selected 5M seed-11 INT8 export. Its SHA-256 matched the viewer’s model file. PyTorch ran the dequantised weights on 33,193 distinct encoder inputs, followed by the shared Node decision policy. This full-split check covers weight quantisation effects. The 50-turn replay above separately checks the WebAssembly implementation.

| Reader | INT8 exact turns out of 32,206 | INT8 pooled accuracy | INT8 mean by world | Changed structured replies vs FP32 |
|---|---:|---:|---:|---:|
| Passage | 15,208 | 47.22% | 47.52% | 0 |
| Plain | 25,572 | 79.40% | 78.90% | 0 |
| Graph | 29,015 | 90.09% | 89.46% | 0 |
| Grid | 23,259 | 72.22% | 72.53% | 6 |
| Hybrid | 28,349 | 88.02% | 87.69% | 0 |

Both precisions achieved the same overall exact-turn count for each reader. Grid gained three correct replies and lost three. The other readers agreed on every action, subject, relation, value and ordered evidence list. Every graph reply also matched in validated wording. Six neural relation predictions changed on graph turns. The set of admitted facts differed in five passages.

On the graph path, exact fact and span extraction rose from 1,124 to 1,126 of 2,000 passages. This accounts for the five-skill mean changing from 81.299% to 81.319%. The graph matched the expected answer and proof on 15,179 of 15,629 factual replies (97.12%), attempted 15,629 of 18,320 answerable turns (85.31%) and completed 277 of 2,000 dialogues without error (13.85%). Small differences in this single seed give little evidence about the direction of quantisation effects on future passages.

The [deployment measurements](results/deployment.json) include both sets of counts, per-panel rates, trace hashes and paired changes. Reproduce after the main FP32 test and export are complete with the command below. Choose an available device on other machines. The diagnostic verifies the selection lock, uses an isolated input cache and writes intermediate files only under the deployment run directory.

~~~sh
python -m reading.deployment --device cuda:1
~~~
