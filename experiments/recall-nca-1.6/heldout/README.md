# Held-out conversational recall

I wrote and froze these dialogues before seeing the implementation, examples, test data, or model outputs. Each of the four categories has three independent dialogues with five questions each. The 60 questions cover each of the six relations ten times. Four speakers report on twelve other people.

Start with empty memory at each heading. Answer each question using only preceding turns in that dialogue. The expected answer before the pipe is for scoring only. Questions add no facts. A correction replaces only that speaker's report about the same person and relation. A withdrawal removes only that report. “I take that back” refers to the speaker's immediately preceding statement. Use `Unknown` for no active report and `Conflict` for different active values.

For pronoun reference, Ruth, Asha and Yara use she/her. Cian, Niko, Étienne and Omar use he/him. “Has faith in” expresses trust, and giving someone a hand means helping them.

## Frozen file

SHA-256 of `dialogues.txt` (UTF-8 with LF line endings)

`e7a9cf0ca8588cf4bfae53c8460ceb494b2ad76baf21c9e481ea2f855cf77a22`
