# Could three existing tools support a memory lab?

> How could ZIPP, SoftN and OAIY work together in a memory lab?

**This is a document lookup with a manually written proposal.** The learned language path has six fields covering trust, residence, help, following, colour and work. Those fields cannot represent the technical details needed for this answer. The demonstration makes no model call and contributes no points to the learned results.

## What the documents support

| Product | Documented capability | Source |
|---|---|---|
| ZIPP | The named WebAssembly release includes a JavaScript engine targeting both browsers and servers. | [README, line 93](https://github.com/f2i-com/zipp.org/blob/541912c5784e684b0fbafdb35698b3b4de7eecbc/README.md#L93) |
| SoftN | Its application code executes in a Worker using ZIPP compiled to WebAssembly. | [README, line 170](https://github.com/f2i-com/softn.com/blob/69282b59fed155e7b9d30f077ad20dfa4fdbb3f5/README.md#L170) |
| OAIY | Programs on the same computer can access models through an API following OpenAI conventions. | [README, line 100](https://github.com/f2i-com/oaiy.com/blob/141d0ea63e8f9eff8a734f4f5e55c6e7885df9bc/README.md#L100) |

## One proposed experiment

1. Build a read-only timeline in a SoftN app. Test a small JavaScript checker against the two reads from Lance to Alice and from Alice to Perth.
2. Let a reviewer approve that fictional trace. Use a separate local client to ask an OAIY model to turn it into a sentence.
3. Paste the draft back into the app and compare it with the recorded person, city and source. Change the city to Hobart and repeat. Reject any draft that changes a supported fact. Keep drafts separate from the memory ledger.

This proposal avoids assuming a direct connection between the sandbox and a model server. The three-way workflow, API compatibility, permissions and model output remain untested.

## Replay

The [evidence file](results/technical.json) contains a short exact excerpt per public README with a pinned commit, Git blob ID and SHA-256 digests for the entire file and the excerpt. Lines are one-based. Character ranges within a line are zero-based and exclude the end position.

The [retriever](eval/technical.py) looks for complete product names in the question. It returns all three records for this question and zero for the unrelated Lance residence question. The answer plan is supplied by hand. No text from these records enters training or the novelty test.

Run `python -B -m eval.technical` for a network-free replay. Run `python -B -m eval.technical --public` to fetch the three pinned public README files, verify the checksums and reconstruct the evidence file. Both commands were checked locally.
