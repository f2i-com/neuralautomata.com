# When one answer becomes the next question

[Open the offline lab](viewer/Recall%20NCA%201.11.html) and select **Try multi-hop**. The transcript includes three reports.

> Mia: Lance trusts Alice.  
> Mia: Alice trusts Vera.  
> Jin: Orla trusts whoever Alice trusts.

**Who does the person Lance trusts trust?** Version 1.10 simplified the question to a single lookup. Its answer, Alice, had a 96.6% readout score. That score described the first address. The 1.11 reader uses Alice to select the second address.

| Step | Memory query | Readout | Controller action |
|---|---|---|---|
| 1 | Who does Lance trust? | Alice | Continue from Alice |
| 2 | Who does Alice trust? | Vera | Answer Vera |

![The two readouts and the final comparison against 1.10](viewer/hops.png)

Replace Vera with Otis. Both Alice’s and Orla’s direct answers become Otis. The two-step question does too. A stronger test changes only Lance’s first edge while preserving both possible targets. With Alice trusting Vera and Dana trusting Otis, changing Lance’s target to Dana changes the second query to “Who does Dana trust?” The response follows the edited edge.

## From English to memory

- [Recursive decomposition](questions.py) peels the outer predicate from a question, then recursively reads each nested subject. “Who does the person the person Lance trusts follows help?” becomes **Lance → trusts → follows → helps**. The plan contains a starting name and fields. It contains no intermediate answers. The lab also accepts the arrow form.
- [The query loop](dialogue.py) reads one outgoing field at a time. Each routed read advances seven ticks and checks the opposite corner of the grid. A complete two-step path takes 14 query ticks. Six steps take 42. Each answer selects the next person. The last step can return a person, colour, city or job. Cycles have a definite answer because the question fixes the number of steps.
- [A learned controller](control.py) proposes **continue**, **answer** or **stop** after every attempted read. Its inputs include the requested depth, current step, neural readout probability mass by value type and source signal strength. The controller never sees the names, words, correct answer or dialogue. English decomposition and the decision to follow the returned name are programmed.
- **Evidence checks** veto unsafe reads. A disagreement stops the path at Conflict. An unconfirmed or mixed value stops it at Unknown. An intermediate result must be a registered person. A decision to finish early or continue beyond the requested depth is refused. The inspector distinguishes the raw readout, the proposed action and the action after these checks. None of the displayed scores estimates the probability that the whole chain is correct.

The grammar covers a limited set of singular outgoing questions. It does not search for an arbitrary path between two names, combine groups of possible answers, or rank explanations. Its explicit path limit is six. The older reader still handles ordinary single-field questions. Unsupported English outside the recognised patterns can still be misinterpreted.

## Two independently written question sets

Each case has one English question, explicit reports and distractors. The authors prepared their own answer keys without access to the implementation. Each set includes missing and disputed steps and mixed relation sequences. Both sets use five matched checkpoints. The counts below repeat each question five times. The first and second sets differ in wording and case mix.

| Condition | First set, 50 questions | Second set, 40 questions |
|---|---:|---:|
| Frozen 1.10 | 17/250 | 30/200 |
| Restart from the original person at every step | 50/250 | 60/200 |
| Read each dynamic address directly at the input cell | 230/250 | 200/200 |
| Use fixed stopping decisions with routed reads | 230/250 | 200/200 |
| **1.11 with routed reads and learned decisions** | **230/250** | **200/200** |
| Supply the intended starting name and field sequence | 250/250 | 200/200 |

On the [first set](chainblind/queries.json), the initial reader answered 46 of 50 correctly at every checkpoint. Four questions used “What does … work as?” The parser rejected those questions. Supplying the intended address plan resolved all four. [Original outcomes](first_path/results/multi_hop.csv) and [scores](first_path/results/multi_hop.json) preserve that first measurement. The grammar was then extended for job and city wording. The [rerun on the first set](results/multi_hop.json) scored 250/250 and is a development check.

The revised reader answered 40 of 40 per checkpoint on the [second set](replication/queries.json), including 20 positive, 10 missing and 10 disputed answers. It matched all 40 intended field sequences. [Raw traces](results/replication.csv) and [score summaries](results/replication.json) include the controls. A perfect score on these scripted cases cannot establish general English comprehension.

[Controlled probes](chain_stress.md) separately exercise repeated verbs, mixed verbs, corrections, cycles, missing links and disagreements. The new reader matched all 3,300 expected reads over 900 trials. Version 1.10 answered 104 questions correctly. In 99 of those trials the first and final answers happened to coincide.

## What the controls establish

**Changing the next address matters.** Restarting from the first name at every step reduced second-set accuracy from 100% to 30%. Direct input-cell retrieval tied the routed version on both clean sets. A deterministic stopping rule tied the learned policy too. These data show the value of composing reads. They do not establish a clean-data accuracy benefit from cellular propagation or the learned controller.

To distinguish the mechanisms, [the intervention experiment](results/interventions.csv) starts with Lance trusting Alice, Alice trusting Vera and Dana trusting Otis. It changes the settled grid before asking the same question. The following outcomes held for all five checkpoints.

| Intervention | Routed reads | Direct input reads |
|---|---|---|
| Intact memory | Vera | Vera |
| Change only Lance’s input cell to Dana | Vera | Otis |
| Change only Lance’s output cell to Dana | Unknown | Vera |
| Change Lance’s target to Dana in all cells | Otis | Otis |
| Erase the input cell once | Unknown | Unknown |
| Hold the output cell at zero | Unknown | Vera |

The routed reader can preserve a settled answer through a local input edit. It can also lose a usable answer if its output is damaged. The direct input control reads cell 0 without advancing time. The routed condition includes both spatial propagation and more elapsed ticks. The results distinguish those mechanisms operationally. They do not isolate a general benefit of propagation.

Try the [damaged-cell example](viewer/hop-probe.png) in the viewer. Erasing the leftmost cell of the third row once leaves a high single-read score for Alice. The controller proposes continuing, but the signal fails the integrity check. The final answer is Unknown.

## Training and replication

[train_control.py](train_control.py) fits a separate 10-input, 24-hidden-unit ReLU network with three outputs for each previous checkpoint, totalling 339 parameters per controller. The frozen neural readout supplies features for synthetic evidence rows with known answers, absent evidence, disagreements, weak signals and mixtures. Labels encode a supervised policy. A valid intermediate person calls for another read. A valid final value calls for an answer. Unusable evidence calls for stopping.

Training uses 9,000 anonymous decisions at depths one through five. AdamW runs 1,050 batches of 192 on CPU with learning rate 0.014 and weight decay 0.003. Seed 11101 generates training rows and 11102 generates 2,200 six-step validation decisions. Before hard checks, the five controllers made 10, 9, 8, 5 and 8 classification errors respectively. These synthetic decisions measure recovery of a specified policy. They are separate from whole-question accuracy.

The [evaluation script](chain_evaluate.py) measures the plan, final answer, per-step decisions and elapsed query ticks. It bootstraps 10,000 paired samples of complete questions using seed 11127. The [reproduction guide](REPRODUCE.md) includes commands and the optional training workflow.
