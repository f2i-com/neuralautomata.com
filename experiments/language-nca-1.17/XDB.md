# Language NCA 1.17 and offline XDB

The viewer and Python call the same [bundled SoftN service](viewer/xdb18.js). The adapter opens an isolated `XDBService` with the storage backend and a fresh in-memory map on each call. It never opens a browser database, connects to peers or searches for user files. Python needs Node.js on the path. Both entry points run offline with the files in this experiment.

## Clarification and approval

Start the [1.17 chat](CHAT.md) with the command below. Use a new file outside the study tree. Omitting the file argument starts a temporary session.

~~~sh
python -B -X utf8 chat117.py --xdb ../example117.json
~~~

The speaker's words, clarification and storage approval are separate steps. “I withdraw my objection” can remove an obstacle without deciding to proceed. In that case an **ASK** needs a yes before the correction reaches approval. A no or unsure leaves the saved record untouched. “I withdraw my request” cancels the proposed change. Neither sentence issues an XDB `RETRACT`. The original event and earlier dated answers remain available.

Each speaker gets a draft with up to six claims. A later message can prompt clarification about a pending claim or a previously saved event. Answering a check of a saved value leaves XDB untouched. If you want to change the value, supply a correction. A tentative change needs a yes before review. Every eligible write requires separate approval. The raw adapter accepts already approved decisions and does not provide a human review interface.

The [1.17 writer](stance/writer.py) keeps a possible change in the speaker's temporary draft. A hypothetical, a suggestion or a withdrawn decision can have zero pending writes. In that case `/review` leaves the conversation open. An explicit decision can make one correction eligible. It still requires `approve` at the review prompt. Use `/cancel` to discard the discussion.

### Evidence for an approved correction

Suppose Mia reported in 2012 that Alice lived in Perth. In 2018 she writes these two messages.

~~~text
A friend suggested changing Perth to Sydney.
I withdraw my objection.
~~~

Mia's first message contains the literal value Sydney. Her second withdraws an objection. At review, the operator answers yes to the clarification and then separately approves the change. The approved correction appends one event for Mia, Alice and the city field. Its evidence includes both messages and the prior assertion with its sequence number. The value span points at Sydney in the first message. Because the speaker omitted the subject, the person span points at Alice in the prior assertion appended to the evidence. The 2012 event stays in history. A query for 2017 still retrieves Perth.

Review rechecks the draft against the current history and the saved file. A changed record or external write can invalidate a draft. A later edit from Jin belongs to Jin’s separate history and can yield a conflict in a combined read. Use fictional data because the approved event can include the full buffered text, even when only one operation was approved.

The CLI uses the same plaintext chat wrapper as 1.8 through 1.16. The [1.9 session](chat.py) is included for the shared history, questions, comparison and regression tests. It has a different writer. Use the same source and name mapping on reload and only one writer per file. The loader checks for changes before replacement. The standalone browser uses the raw XDB image in tab memory and supports explicit JSON export.

## Try one batch

Run from the experiment directory. These synthetic decisions illustrate the interface between the language gate and storage. In the lab and chat, the writer supplies the proposed action and offsets. The user chooses which changes to approve.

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
- A write needs two non-overlapping literal word spans in the stored evidence. Each pair is a zero-based start and exclusive end in Unicode code points. The value may occur before the subject. A scalar value must match its slice ignoring case. The language gate resolves names to IDs and checks assertion, direction and uncertainty.
- The older session API supports retractions. The 1.17 draft editor does not. An explicit retraction uses `Unknown` as its value, with `spans` set to null or a pair of nullable spans. It appends a record and preserves earlier evidence. The caller replays the action against that source, subject and field.
- The effective year is an integer from 1000 to 9999 or null. Each accepted action gets the next `seq` starting at 1 in arrival order. An optional nonnegative integer `trial` identifies an evaluation example. Other decision fields are discarded.

## Saving and replay

The return value contains the complete `events` list and a portable JSON `image` with `format` set to `lnca-xdb-1.8`, `count` and `items`. Save only the image. Each item holds one SoftN collection as serialized by the SDK. Each approved event goes through one `db.create` and is read back through `db.getAllRaw`. Collections hold up to 64 records because the storage backend rewrites a collection on each create. A Python batch uses one Node process. XDB records have creation timestamps, so compare events when checking repeatability.

For optional file storage, `xdb18.apply_file(path, decisions)` reads the selected file, validates and appends in memory, then flushes and atomically replaces the image. The parent directory must exist. Use a single writer per file. `xdb18.apply_file(path)` reopens an image or returns an empty ledger if the file is absent. A read or an all-null batch leaves the filesystem unchanged.

Use trusted synthetic data. Images contain the original approved text in plaintext. Shape checks catch damaged records and sequence gaps. A person who can edit a file or call the adapter can fabricate a well-formed approval. Reuse the same name and source registry for replay because IDs alone do not identify the speaker or participants across sessions.

## Verify or rebuild

Run `python -B -X utf8 tests/test_chat117.py -v` for the new withdrawal and approval cases. Run `python -B -X utf8 tests/test_chat116.py -v` to check decisions, withdrawals, speaker and year isolation, stale file protection and historical recall after reopening. Run `python -B -X utf8 tests/test_xdb18.py -v` to check isolation, rejection, cross-runtime replay, file replacement and a 3,000-record batch. Run `python -B -X utf8 tests/test_chat18.py -v` to check the model, chat confirmation and replay. Run `python -B -X utf8 tests/test_chat19.py -v` for the scope and source examples, conflict resolution and reopening older reports. No SDK checkout is needed to run these tests.

For development, [build.cjs](xdb/build.cjs) bundles [adapter.mjs](xdb/adapter.mjs) and the trusted local `packages/@softn/core/src/runtime/xdb-service.ts` from SoftN 0.0.70 with esbuild 0.28.2. Set `SOFTN_SDK` to the absolute path of that SDK checkout. The builder resolves esbuild from the existing project dependencies. From the experiment directory run

```sh
node xdb/build.cjs --check
node xdb/build.cjs
```

The first command compares the rebuilt bytes to the distributed bundle. The second replaces the bundle. The build disables host storage probes, the native loader and host debug detection. The generated JavaScript includes the SoftN contributors' NOTICE, the Apache 2.0 license and the build changes in its opening comment. Keep that comment with distributed copies.
