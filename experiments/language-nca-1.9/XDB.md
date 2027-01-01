# Language NCA 1.9 and offline XDB

The viewer and Python call the same [bundled SoftN service](viewer/xdb18.js). The adapter opens an isolated `XDBService` with the storage backend and a fresh in-memory map on each call. It never opens a browser database, connects to peers or searches for user files. Python needs Node.js on the path. Both entry points run offline with the files in this experiment.

## Review changes before storage

The browser and `python -B -X utf8 -m guard.chat` include the supplemental side-detail check. For a saved chat use `python -B -X utf8 -m guard.chat --xdb ../study.json`. The reviewed session asks before every proposed mutation, including retractions. A missing span for an approved aside, a refused report or a declined proposal produces no new event.

## Run the original first-study chat

From the experiment directory, run `python -B -X utf8 chat.py --demo` for an in-memory example or `python -B -X utf8 chat.py` to type your own reports. Use the experiment's [Python dependencies](requirements.txt) and Node.js. For example, try these lines in order.

```text
Mia: [2008] Alice lives in Perth.
Mia: [2011] Alice is trusted by Lance.
Mia: [2015] Alice lives in Sydney, as far as I know.
Where does the person Lance trusts live?
Mia: [2018] I forget the street, but Alice lives in Sydney.
Where does the person Lance trusts live?
Jin: [2020] Alice lives in Hobart, per an anonymous tip.
Where does Alice live?
Jin: [2021] Alice lives in Hobart.
Where does Alice live?
Jin: [2022] I retract that Alice lives in Hobart.
Where does Alice live?
As of 2012, where does Alice live?
Mia: The teacher’s name is Alice.
What is Alice’s job?
```

The first question follows Lance’s trust link to Alice and returns Perth. Mia’s second Sydney report leaves only the street in doubt, so the next answer is Sydney. The anonymous tip leaves that answer alone. Jin’s direct report creates a conflict. Jin retracts it, restoring Sydney. The 2012 answer remains Perth. The final question returns teacher.

The chat prints the model’s highest scoring interpretation of each report. It can mistake wording about the source or the scope of uncertainty. Scores do not measure whether the underlying report is true. There is no reputation ranking between Mia and Jin. A held report leaves the active facts and conversation focus unchanged. A statement with no source prefix uses the first source.

To save a chat, run `python -B -X utf8 chat.py --xdb ../study.json`. The CLI shows the proposed action and asks for `y` or `yes` before each write or retraction. Pressing Enter declines. Declined and held statements never reach XDB. The file appears on the first confirmed action. `/quit` exits. `/reset` clears an in-memory session and is disabled for saved chats. The demo and `--xdb` are mutually exclusive.

For a custom registry, start with `python -B -X utf8 chat.py --names Orla Lance --sources Tess Max --xdb ../study.json` using a fresh filename. Reopen with the same `--xdb` path. Chat saves the registry, source mapping and image together in a single `lnca-chat-1.8` JSON object. This is the same file format as Language NCA 1.8. Opening an earlier file preserves its accepted events, even if the 1.9 writer would decline the same sentences today. An explicitly supplied registry must match the saved one. Reopening replays the event history into the grid and restores the last correction target per source. Question and pronoun focus start fresh. Use one writer per chat. The program checks for a changed file before replacement, without locking it.

Chat preserves the report after stripping the source and surrounding whitespace. Dated reports keep their original date prefix and offsets. The dialogue wrapper can expand `Actually, Hobart.` against that source's last written field or `She likes green.` against the current focus. Chat shows the expanded sentence and uses it as the evidence in those cases. An approved `I retract that …` clears that speaker's slot for the subject and field at the effective time. It leaves other sources intact. Review the proposed slot carefully because retraction does not check for equality with the previous value.

In Python, `chat.Session(xdb=path, confirm=callback)` calls the supplied function with a readable proposal. Returning `True` accepts it. Programmatic sessions that omit the callback automatically commit model-approved decisions. Use `session.image` for a standalone XDB image. The low-level image helpers below expect just the image, while chat files also contain the registry and sources.

## Try one batch

Run from the experiment directory. These synthetic decisions illustrate the interface between the language gate and storage. In the experiment the gate supplies the approval, action and offsets.

```python
import xdb18

claim = {
    "action": ["WRITE", "S0", "P1", "city", "Perth"],
    "text": "Orla lives in Perth.",
    "year": 2012,
    "spans": {"person": [0, 4], "value": [14, 19]},
    "approved": True,
}
hold = {"action": None, "text": "Maybe Orla moved.", "approved": False}
result = xdb18.apply(None, [claim, hold])
assert result["events"] == [dict(claim, seq=1)]
assert xdb18.apply(result["image"], []) == result
```

In a browser, load `viewer/xdb18.js` as a classic script and call `await XDB18.apply(image, decisions)`. Node can use `require('./viewer/xdb18.js').apply(image, decisions)`. Start with `null` in JavaScript or `None` in Python. Supply the returned image for the next batch. An empty array reads and checks every record.

## What enters the ledger

- A null action contributes no record or text. Every other action must be an approved five-string `WRITE` or `RETRACT`. One invalid decision fails the batch. The caller retains the previous image.
- The source is `S0` through `S3` and the subject is `P0` through `P11`. Values for `trusts`, `helps` and `follows` are person IDs. The `city`, `colour` and `job` values follow the [cell vocabulary](lnca/tokens.py).
- A write needs two non-overlapping literal word spans in the original text. Each pair is a zero-based start and exclusive end in Unicode code points. The value may occur before the subject. A scalar value must match its slice ignoring case. The language gate resolves names to IDs and checks assertion, direction and uncertainty.
- An explicit retraction uses `Unknown` as its value, with `spans` set to null or a pair of nullable spans. It appends a record and preserves earlier evidence. The caller replays the action against that source, subject and field.
- The effective year is an integer from 1000 to 9999 or null. Each accepted action gets the next `seq` starting at 1 in arrival order. An optional nonnegative integer `trial` identifies an evaluation example. Other decision fields are discarded.

## Saving and replay

The return value contains the complete `events` list and a portable JSON `image` with `format` set to `lnca-xdb-1.8`, `count` and `items`. Save only the image. Each item holds one SoftN collection as serialized by the SDK. Each approved event goes through one `db.create` and is read back through `db.getAllRaw`. Collections hold up to 64 records because the storage backend rewrites a collection on each create. A Python batch uses one Node process. XDB records have creation timestamps, so compare events when checking repeatability.

For optional file storage, `xdb18.apply_file(path, decisions)` reads the selected file, validates and appends in memory, then flushes and atomically replaces the image. The parent directory must exist. Use a single writer per file. `xdb18.apply_file(path)` reopens an image or returns an empty ledger if the file is absent. A read or an all-null batch leaves the filesystem unchanged.

Use trusted synthetic data. Images contain the original approved text in plaintext. Shape checks catch damaged records and sequence gaps. A person who can edit a file or call the adapter can fabricate a well-formed approval. Reuse the same name and source registry for replay because IDs alone do not identify the speaker or participants across sessions.

## Verify or rebuild

Run `python -B -X utf8 tests/test_xdb18.py -v` to check isolation, rejection, cross-runtime replay, file replacement and a 3,000-record batch. Run `python -B -X utf8 tests/test_chat18.py -v` to check the model, chat confirmation and replay. Run `python -B -X utf8 tests/test_chat19.py -v` for the scope and source examples, conflict resolution and reopening older reports. No SDK checkout is needed to run these tests.

For development, [build.cjs](xdb/build.cjs) bundles [adapter.mjs](xdb/adapter.mjs) and the trusted local `packages/@softn/core/src/runtime/xdb-service.ts` from SoftN 0.0.70 with esbuild 0.28.2. Set `SOFTN_SDK` to the absolute path of that SDK checkout. The builder resolves esbuild from the existing project dependencies. From the experiment directory run

```sh
node xdb/build.cjs --check
node xdb/build.cjs
```

The first command compares the rebuilt bytes to the distributed bundle. The second replaces the bundle. The build disables host storage probes, the native loader and host debug detection. The generated JavaScript includes the SoftN contributors' NOTICE, the Apache 2.0 license and the build changes in its opening comment. Keep that comment with distributed copies.
