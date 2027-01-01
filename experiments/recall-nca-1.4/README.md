# Recall NCA 1.4 · Relationships and conflict

[Open the offline lab](viewer/Recall%20NCA%201.4.html) · [Lab guide](viewer/README.md) · [Reproduce the study](REPRODUCE.md) · [Results](summary.csv) · [Independent audit](audited.csv) · [Published 1.3](https://neuralautomata.com/experiments/recall-nca-one-three/)

**The grid kept four relationships separate for each of 16 people, flagged disagreements and recovered the remaining report after a retraction.** Across five training seeds it answered every probe after 512 distracting turns in 96 controlled histories. It also completed all 16 longer, changing conversations per seed without any wrong answers or state resets.

The strongest lesson came from a model that looked equally good on short examples. Its gates let a small amount of information through on every unconfirmed remark. After 512 repetitions of a misleading suggestion, its accuracy was **0%**. Disabling both writing and erasing for unconfirmed turns and questions restored **100%** on the same checkpoints.

![The interactive lab showing Will’s conflicting trust reports, messages, memory and output probabilities](viewer/preview.png)

## Try a conflict

In **Two sources disagree**, A says Will trusts Maya and B says Will trusts Bill. Will also likes blue and helps Luca. The grid answers **Conflict** for trust. Use **Check all four** to inspect the other answers.

Add a turn in which B withdraws its report about whom Will trusts. The answer becomes **Maya**. A new report from A can change that answer. If both sources withdraw their reports, the answer becomes **Unknown**. Try adding distractions before asking again.

Each source has one current answer for each person and relationship. A later statement supersedes only that source’s previous answer about the same thing. Agreement gives a value. The model flags disagreement without choosing a winner. This is an explicit definition of the task, with no assumption that one source knows the truth.

## What changed since 1.3

[Recall NCA 1.3](https://neuralautomata.com/experiments/recall-nca-one-three/) stored one favourite colour per person. Its direct queries could disturb memory. The public lab protected the session by reading a temporary copy.

In 1.4, **likes** takes a colour. **Trusts**, **helps** and **follows** each take a person. Each turn supplies an act, a subject, a relationship and an optional value together. The network is told which turns are reports, retractions, suggestions, questions, jokes or casual mentions. This makes the input protocol different from 1.3’s word stream, so a comparison of the scores alone cannot isolate the architectural change.

The [Python session](stream.py) keeps the state left by every question. It stores only model tensors and the current grid. The browser replays an editable history to support scrubbing and independent checks. The reference reports shown below the animation are computed separately for scoring and never fed to the network.

## Evidence from the experiments

Each model used five seeds. All comparisons below use the same evaluation histories across seeds and variants. The numbers describe these test sets. Repeated questions, shared histories and seeds reused during development limit what can be inferred from pooled counts.

| Test per seed | Main model | Trained on final answers alone |
| --- | ---: | ---: |
| Four relationships for one subject, 256 questions | 100% | 100% |
| 64 facts on each of four boards, 256 questions | 100% | 100% |
| Same boards after 64 more updates, 256 questions | 100% | 74.3% |
| All 39 answers correct in each edit sequence, 64 sequences | 100% | 0% |
| Eight acts on held-out and unseen keys, 640 questions | 100% | 73.8% |
| 512 distracting turns, 96 queries | 100% | 70.8% |
| 128 live questions in each of 96 histories | 100% | 72.4% |
| 256 changing questions in each of 16 sessions | 100% | 65.0% |

**Learning to keep separate reports.** The training labels for the main model include the final answer and the two active reports at the queried address. This extra loss teaches the grid to preserve the evidence needed for a later retraction. The baseline saw identical inputs, initial weights, optimiser settings and final answers. It missed every case in which the later speaker withdrew after a renewed disagreement. Tracking the untouched relationships was easy for both. Comparing [main](audited.csv) and [answer only](audited_answer.csv) shows why testing only the first round of facts would hide the failure.

**Long distractions.** The [gap test](challenge.py) follows 96 histories, with equal numbers of values, absent reports and conflicts across eight unseen subject–relationship pairs. Each shuffled block includes four remarks about the target, one each of Maybe, Asks, Jokes and Chat. The other four turns update different keys, including the same person with a different relationship and a different person with the same relationship. A mixed run of 512 turns contains 256 direct mentions of the target. The main model also passed the subsequent retraction, new claim, agreement and removal probes. Those tests distinguish selective retention from simply freezing memory.

**Ongoing dialogue.** The 128-question test inserts a scored live query after each distracting turn. The [switching test](dialogue.py) instead fills all 64 keys and changes the question throughout a session. Each key goes through disagreement, withdrawal of the first claim, correction of the survivor and withdrawal of the last claim. A misleading mention comes between every change and question. This gives 832 turns and 1,536 routing ticks per session. All 20,480 answers across the five main checkpoints were correct. No probes in either live test restore an earlier state.

### Which design choices mattered?

| Five-seed mean accuracy | Before distractions | After 128 | After 512 | 512 identical suggestions | Lost reader memory¹ |
| --- | ---: | ---: | ---: | ---: | ---: |
| Main | 100% | 100% | 100% | 100% | 100% |
| No enforced A/B symmetry | 100% | 100% | 100% | 100% | 100% |
| No memory mixing between neighbours | 100% | 100% | 100% | 100% | 33.3% |
| Smooth sigmoid gates | 100% | 90.0% | 33.3% | 0% | 33.3% |
| Person key only | 100% | 33.3% | 32.3% | 99.2% | 32.3% |
| Both speakers share actions | 68.3% | 66.7% | 63.3% | 68.3% | 60.0% |
| Treat unconfirmed mentions as A reports | 93.3% | 6.7% | 6.7% | 33.3% | 6.7% |
| Final answer loss alone | 66.7% | 74.2% | 70.8% | 67.5% | 58.3% |

¹ After 512 mixed distractions and six quiet ticks, zero only the lower-right memory, then send the question. Neighbour mixing can restore the reader from intact copies upstream. Removing mixing leaves ordinary recall intact but loses that recovery. The [untied controller](audited_free.csv) also passed the independent audit. Enforcing source symmetry was unnecessary on these tests.

### Why the smooth gates failed over time

For seed 1, a **Maybe** had write strength 0.00605 and erase strength 0.00609 in each bank. Repeated suggestions slowly displaced the previous evidence. A small value on a short example can be large in aggregate. On all five main models, the clipped controller reached exact zero for both strengths on Maybe, Jokes and Chat. Questions had zero erase strength and carry a zero object vector, so they also caused no local write.

We intervened after training on all five smooth checkpoints. The four report and retraction actions were left unchanged. Each intervention changed only the indicated gates for Maybe, Asks, Jokes and Chat.

| Intervention on the smooth model | 512 mixed turns | 512 repeated suggestions |
| --- | ---: | ---: |
| Unchanged | 33.3% | 0% |
| Disable writes | 55.0% | 33.3% |
| Disable erasure | 35.0% | 33.3% |
| Disable both | 100% | 100% |

This [diagnostic](leakage.csv) isolates both forms of interference. The main scores use the trained gates without any intervention. See [all gate values](gates.csv) and [per-seed scores](challenge.csv).

## Inside the grid

A 4 × 4 array receives one structured turn at the upper left. Every tick the other cells receive the mean of their north and west neighbours’ previous signals. The lower-right cell alone scores answers. Six edges separate input and output. The 88-channel signal contains the key, object vector and four controller outputs.

Each cell stores two 64 × 20 matrices, one for each source. The full grid uses 160 KiB for these matrices in float32. A key is the tensor product of fixed orthonormal Walsh codes for the subject and relationship. This gives 64 exactly orthogonal keys. Each object has a fixed one-hot vector. Questions and retractions use the zero vector.

For each bank, let M be its memory, k the incoming key and v the object. The shared controller supplies write strength w and erase strength e.

~~~text
P      = 0.8 M + 0.2 mean(upstream M)      at the input cell P = M
M_next = P + k (w v − e Pᵀ k)ᵀ
~~~

The direction of a single update is fixed by the input key. The controller maps eight acts through a 16-unit tanh layer to two write and two erase gates with hard sigmoid activation. The main variant ties the two speakers by swapping bank positions and averages the bank responses for the other acts. It learns which gates to open. A shared per-object reader processes the two retrieved strengths and outputs one score per possible value. Summed hidden features feed a second head for Unknown and Conflict. The learned controller and reader total **547 trainable parameters**. No external history search, equality test or conflict rule supplies a model answer.

**Communication check.** In a balanced panel with two cases per answer class, each main seed got 44/44 intact. Cutting all links, severing the middle of the grid or erasing all state before the question each left 2/44 correct. Changing only the question’s subject or relationship had zero effect on the scores before the sixth hop. At six hops every decision changed on those paired tests.

**Limits.** The fixed codebook effectively assigns a separate address to every allowed combination. The single input and equal path lengths also make cells at the same distance redundant on an intact board. A seven-stage chain can reproduce that computation. These results show communication and persistence in this design. They do not establish a need for two-dimensional routing or unlimited capacity. The model has two labelled sources, four single-answer relationships and a fixed set of 16 names. It does not parse free text, infer who is reliable or hold several simultaneous objects for one source and relationship. For example, a second “A says Will trusts …” replaces A’s original report.

[Training and verification](REPRODUCE.md) · [Raw audit](audited.json) · [Session results](dialogue.csv) · [Lab instructions](viewer/README.md)
