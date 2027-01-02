# Does an explicit definition transfer?

Use **Teach** to preview “A daxed B means A helped B.” Confirm it and ask who helped Ben after reading “Iris daxed Ben.” Undo the definition and replay the same question. The reader should return to unknown. A term belongs to a session. The neural weights stay frozen.

## Design

This developer-authored synthetic diagnostic uses 24 invented verbs, one family per verb. Twelve definitions preserve direction and twelve reverse it. Each has four new passages, each with four questions. The two names used when illustrating the lesson are absent from every transfer passage. All conditions use the same 2.4 worker. Each passage clears the graph and dialogue. Only the typed condition retains an active definition.

- **No glossary** reads the text directly.
- **Literal phrase** gets a single example sentence and its equivalent. It substitutes that exact sentence if found. It answers all 24 seen examples correctly. Every transfer passage intentionally changes the names, so this comparator has no transfer mechanism.
- **Typed lesson** stores a confirmed two-slot mapping. The same mapping applies to the example and new participants. Undo and a separate untrained session each repeat all four passages.

The four variants are a direct use, swapped arguments, an offer involving the taught term, and another invented word that was never taught to this reader. Questions ask for the helper, recipient, reverse helper and an unrelated current home. A correct answer requires the full value set, action and one-based supporting sentence set. Neither the case IDs nor gold outcomes reach the worker. The input templates are shared and narrow. These 24 groups measure variable binding under a controlled vocabulary and give little information about natural conversation.

## Results

| Condition | Action and values | With evidence | Complete stories | Positive transfers |
| --- | ---: | ---: | ---: | ---: |
| No glossary | 288/384 | 288/384 | 48/96 | 0/96 |
| Literal phrase | 288/384 | 288/384 | 48/96 | 0/96 |
| Typed lesson | 383/384 | 383/384 | 95/96 | 95/96 |

All 95 exact positive transfers cited their lesson and sentence. Forward mappings scored 47/48 and reverse mappings 48/48. **One day, Luna sponked Omar.** produced two helpers, One and Luna. The reader treated an introductory word as a participant. No question about an offer or an untaught word produced a false positive. The 48 reverse-direction negative controls and 96 unrelated homes stayed correct.

The typed reader gained 95 turns and lost none against either comparator. The resulting gain was 24.74 percentage points, with a 95% paired bootstrap interval of 24.22 to 25.00 points using 10,000 draws of whole verb families with replacement (seed 2401). This interval reflects variation within these templates only. The transfer test deliberately favours a rule that can bind new arguments.

## Scope and review

All 384 recorded results returned to baseline after undo, including the wording and evidence. A fresh session reproduced the baseline too. In each group the preview, import, edit conflict, replacement, undo, deletion and reset checks passed. A fictional instruction did not install a definition. All 73 proposed XDB writes involving a lesson were rejected, including the mistaken participant. The worker also rejected all 96 direct save requests missing confirmation. These are labelled `staleRejections` in the frozen audit. No unapproved save succeeded.

The additional isolation test created three active dispatchers per verb, one with each direction and one untrained. All 24 groups stayed isolated. Each rejected an earlier revision and accepted a separately confirmed home in a disposable XDB image. The test discarded those images. It never wrote browser storage.

## Reproduce locally

From the experiment directory, run the following with Node.js 24.

```sh
node glossary/generate.cjs --verify
node glossary/run.cjs --verify
node glossary/isolation.cjs --verify
```

The main runner checks source and case hashes in `freeze.json`. The synthetic generator and scoring script were locked before their first full run. The separate isolation test followed the initial benchmark. Omitting `--verify` regenerates the corresponding artifacts. See [summary](summary.json), [lifecycle audit](audit.json), [isolation checks](isolation.json), [cases](cases.json) and [all turn traces](traces.jsonl.gz).
