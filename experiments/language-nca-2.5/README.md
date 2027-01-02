# Language NCA 2.5

Two offline readers use the same six small neural classifiers. The passage reader keeps track of the people in a conversation. Book Mode adds a local bookshelf, chapter limits and evidence that opens at its original position. No installation or account is needed to open either HTML file.

| Start here | What to try |
| --- | --- |
| [Conversation reader](Language%20NCA%202.5.html) | Read the example, ask all five questions and open the Voices tab. Change the speaker or add a disagreement, then replay. |
| [Book Mode](book/Language%20NCA%202.5%20Book%20Mode.html) | Try the sample or import a UTF-8 text file. Preview the chapters and change **Read through**. Follow a citation back to the source. |
| [First conversation study](study.html) | Compare the original frozen 2.5 with 2.4 on 512 new questions, including negative cases. |
| [Nested report study](paths/study.html) | Compare the second reader with the first on 192 new questions. |
| [Book study](book/study.html) | Inspect the 60 provisional questions, the planted markers and the novel diagnostics separately. |

Open the readers in a browser. The study pages work offline when the folder structure is preserved. If the bookshelf says **temporary**, closing it loses the imported books. Chromium and Firefox retained the standalone bookshelf on this Windows desktop. WebKit used temporary storage. Keep the original TXT files. Moving an HTML file, changing profile or clearing browser data can affect access.

## Try a conversation

> At noon, Mira told Leo that Finn helped Iris. At dawn, Ada told Sam that Bea told Pat that Theo helped Iris. Bo overheard Mira. Leo believes Finn helped Iris. In fact, Noor helped Iris.

| Question | Answer | Evidence |
| --- | --- | --- |
| Who spoke first? | Ada | Sentences 1 and 2 |
| Who did Ada say Bea told? | Pat | Sentence 2 |
| Who heard that Finn helped Iris? | Leo and Bo | Sentences 1 and 3 |
| Who did Mira tell that Finn helped Iris? | Leo | Sentence 1 |
| Who believes Finn helped Iris? | Leo | Sentence 4 |
| Who actually helped Iris? | Noor | Sentence 5 |

Speaking, being addressed, overhearing, believing, doubting and doing something carry different evidence. A nested quotation stays inside its enclosing report. Only the last explicit position of a given person on a given claim is active. A different person can still have the opposite view. Discourse records stay out of XDB review. Books and book annotations have an independent local store.

## Results with supporting evidence

| Synthetic evaluation | 2.4 main | First 2.5 | 2.5 Paths | Latest app |
| --- | ---: | ---: | ---: | ---: |
| First panel | 100/384 | **337/384** | 382/384¹ | 382/384¹ |
| Stress questions | 34/128 | **102/128** | 128/128¹ | 128/128¹ |
| Fresh nested report reserve | 51/192 | 105/192 | **112/192** | 191/192¹ |

¹ Developers had seen these cases. Use the bold entries to judge each new version on fresh material. The last column measures fixes on known cases. It cannot establish how well the app will handle new prose. The [frozen first reader](viewer/Language%20NCA%202.5.html) and [Paths reader](paths/Language%20NCA%202.5%20Paths.html) remain runnable.

The first panel included 48 order questions, 36 addressee questions and 44 hearing questions. The first reader got all of these right. It got 18 of 48 nested reports right. On the fresh reserve, Paths gained seven correct answers over the first build, all on nested reports. Its 32/84 on those reports and 4/12 on order show how strongly the results depend on wording. The lexical speech control tied the hybrid in both rounds. The data support better role tracking in this system. They do not isolate a gain from learned speech classification or cellular memory.

The [supplied development checks](kit/README.md) scored 38/38 for the earlier questions, 29/29 for actors and time, and 26/26 for trust. A current trust query can now fall back to a supported graph fact when matching events are absent or hypothetical. A nameless reporting frame no longer breaks other questions in a long text.

## Book Mode

Import [Pride and Prejudice](https://raw.githubusercontent.com/GITenberg/Pride-and-Prejudice_1342/master/1342-0.txt) as a local TXT. Through chapter 34, ask “Who does Elizabeth Bennet marry?” The reader withholds the answer. Advance to 61 and repeat the question. The engagement, announcement and later marriage support Mr. Darcy. Ask “Why did she refuse him the first time?” to see the three objections from her point of view in chapter 34. This is a guided example with hand-written patterns for the passages. The novel texts are external data.

Both the full-passage and book interfaces retrieved all ten planted markers with exact offsets. In a separate provisional test of ten independently written short stories, Book Mode scored **33/60** including evidence, compared with **27/60** for the graph and **23/60** when limited to the last chapter. All eight explicit reasons were correct. All six identity questions failed. The next priority is full names, shared surnames and aliases with their own evidence, followed by time and multi-step links.

[Methods, controls, reproduction and limitations](METHOD.md) · [Book tests and timing](book/README.md) · [File checksums](checksums.sha256)
