# A fresh English check

Six short [dialogues](dialogues.txt) were written and labelled after the final language changes. Their 30 questions were frozen before the first evaluation. The author knew the task, example language and limitations. These are authored probes of familiar and more conversational wording. They are neither a blind human study nor a random sample of everyday speech.

| Wording | Questions correct | Rejected questions | Other errors | Perfect sessions |
| --- | ---: | ---: | ---: | ---: |
| Direct | 75/75 | 0 | 0 | 15/15 |
| Conversational | 57/75 | 5 | 13 | 2/15 |
| Combined | 132/150 | 5 | 13 | 17/30 |

Each seed saw the same six dialogues, with one live grid per dialogue. A session was perfect if all five questions were answered correctly. The five seeds scored 27, 26, 27, 26 and 26 out of 30. Counts across seeds reuse the same questions. The conversational cases also change the facts and speakers, so this comparison does not isolate wording alone.

**Where answers went wrong.** All seeds retained Anders after Beth said “Miki follows Iván these days.” The new statement was rejected. All seeds also declined “Who has Anders put his trust in?” because the reference guard required an explicit name in place of “his”. Four seeds answered Conflict for Zohra’s occupation after Arwen said “I was wrong about Zohra’s job.” The annotation treats this as a withdrawal, leaving Jonas’s nurse report. Three seeds kept Darwin when Maeve announced a move to Sydney.

Cléo and Cleo denote different individuals. Case changes preserve identity. In the announcement dialogue, “she” refers to Maeve. Statements of doubt and guesses make no change. Missing answers use Unknown. Rejected questions count as errors. Rejected statements are recorded separately because declining a distraction can be appropriate. The examples include 27 rejections among 95 conversational statements, counting repeats across seeds.

## Reproduce

Run `python -B fresh/run.py` from the 1.5 folder with Python and NumPy. The script checks the dialogue fingerprint, separates labels from input, sends each sentence through the live interface and writes [per-turn outputs](predictions.csv), [per-seed totals](summary.csv) and [input hashes](hashes.json). The labels are only used to score the answers. An exact replay reproduced all three result files.
