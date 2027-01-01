# Independent question panel

This is an evaluation of question plans. It contains 72 questions, each with a different starting name. It supplies no graph or answer. The scorer should compare both the starting name and the entire ordered list of fields. Score an invalid plan, an abstention or an extra field as incorrect. Report a separate count for each depth. Retrieval accuracy needs an additional test with factual evidence.

I prepared this panel without reading the Language NCA 1.1 implementation, predictions or checkpoints. The brief supplied the task, an example of nested wording, the six field names and the supported lengths. Freeze all inference settings before opening the panel. Pass the question and a registered name list to the reader. Keep the ID, target name and expected fields with the scorer. The arbitrary hexadecimal IDs and shuffled order carry no deliberate labels.

## Composition

Each depth from one through six has 12 questions. At each depth every terminal field appears twice. At every intermediate position trust, following and help appear four times each. Starting names are distinct single words in Unicode NFC. Of the 72 names, 52 contain non-ASCII letters. The order and assignments were shuffled using Python's random.Random with seed 973152. The JSON itself is the fixed, authoritative fixture.

Eight questions per depth use simple question forms. The four variants at each depth vary the outer wording, add a relative pronoun or use an alternative such as passive voice. Plans always start with the named person. The nested wording deliberately includes repeated verbs and mixed verbs. It becomes artificial at longer depths. This controlled challenge cannot establish performance on unrestricted conversation or a novel distribution of natural language.

I reviewed the wording and reconstructed every plan a second way. I counted the nested subjects, read the corresponding verbs outward from the starting name, then identified the final predicate independently from the remaining question. All 72 reconstructed plans matched. The same frame can occur across many questions, so the observations are not independent samples of English.

Verify the checksum before scoring. From this folder run the following command.

~~~sh
python -c "import hashlib,pathlib; p=pathlib.Path; assert hashlib.sha256(p('blind.json').read_bytes()).hexdigest()==p('blind.sha256').read_text().split()[0]"
~~~
