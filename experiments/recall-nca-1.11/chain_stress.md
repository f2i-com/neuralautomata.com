# Outgoing questions over two to six hops

| Requested hops | 1.10 correct | 1.11 correct |
|---:|---:|---:|
| 2 | 44/180 | 180/180 |
| 3 | 30/180 | 180/180 |
| 4 | 0/180 | 180/180 |
| 5 | 30/180 | 180/180 |
| 6 | 0/180 | 180/180 |
| **All** | **104/900** | **900/900** |

Both versions answered all 900 one-hop controls correctly. Of the 796 wrong multi-hop answers in 1.10, 548 matched the first hop. In 99 of its 104 correct answers, the first hop already matched the final answer. In 1.11 all 3,300 recorded steps matched the expected person, field and value, and the controller chose the expected action at every step. Version 1.10 exposes no step trace.

Lance trusts Mara, Mara follows Iris, and Iris helps Vera. The question “Who does the person the person Lance trusts follows help?” should return Vera. After that query, Ken corrects his report in one branch. Mara follows Cora, who helps Bella. The answer should become Bella. A separate branch changes only the last fact so Iris helps Otis. The answer should become Otis.

Each depth has six verb sequences, with each of trust, follow and help starting one repeated sequence and one mixed sequence. Every sequence is tested in six situations. The original graph includes distracting facts about Lance and Mara. Two edits test different parts of the path. Removing or disputing the penultimate edge should stop the answer at “Unknown” or “Conflict”. In a two-person cycle, the expected answer is Lance after an even number of steps and Mara after an odd number.

The script verifies all setup reports and computes the expected path from the supplied facts. It asks the full English question through `Session.ask` and the first-hop question on a separate copy. The 180 cases per version repeat on seeds 1–5. Run `python chain_stress.py` for [summary counts](results/chain_stress.csv) and [case traces](results/chain_stress_cases.csv).
