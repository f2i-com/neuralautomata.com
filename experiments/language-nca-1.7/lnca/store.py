"""A bounded exact executor. It receives typed operations and cannot parse a sentence."""
from __future__ import annotations

from dataclasses import asdict, dataclass
from hashlib import sha256
import json
import os
from pathlib import Path
import sqlite3
import subprocess
from tempfile import NamedTemporaryFile

from .tokens import FIELDS

VERSION = 1
ATTRIBUTES = frozenset((*FIELDS, "owner", "holder", "before", "definition"))
EDGES = frozenset(("trusts", "helps", "follows", "owner", "holder", "before"))
BLOCKED = frozenset(("Unknown", "Conflict"))
MAX_HOPS, MAX_EVENTS, MAX_PENDING = 6, 65_536, 32


def encode(data):
    return json.dumps(data, sort_keys=True, ensure_ascii=False,
                      allow_nan=False, separators=(",", ":")).encode("utf-8")


def label(x):
    if (type(x) is not str or not 0 < len(x) <= 128 or x != x.strip()
            or not x.isprintable() or x in BLOCKED):
        raise ValueError("A name or value is absent, reserved or malformed")
    return x


def relation(x):
    if label(x) not in ATTRIBUTES:
        raise ValueError("Unsupported field")
    return x


@dataclass(frozen=True, slots=True)
class Event:
    seq: int
    op: str
    source: str
    person: str
    field: str
    value: str | None
    v: int = VERSION
    span: tuple[int, int] | None = None
    messenger: str | None = None
    polarity: int = 1
    time: str = "current"
    certainty: str = "confirmed"
    reason: str = "statement"
    supersedes: int | None = None
    evidence: tuple[int, ...] = ()

    def __post_init__(self):
        if type(self.v) is not int or self.v != VERSION or type(self.seq) is not int or not 1 <= self.seq <= MAX_EVENTS:
            raise ValueError("Bad event version or sequence")
        if self.op not in ("WRITE", "RETRACT", "LINK", "CANCEL", "RESOLVE"):
            raise ValueError("Unsupported event")
        label(self.source)
        label(self.person)
        relation(self.field)
        if self.op == "RETRACT":
            if self.value is not None:
                raise ValueError("A tombstone carries no answer")
        else:
            label(self.value)
        if self.messenger is not None:
            label(self.messenger)
        if self.span is not None:
            if (type(self.span) not in (list, tuple) or len(self.span) != 2 or
                    any(type(k) is not int for k in self.span) or not 0 <= self.span[0] < self.span[1]):
                raise ValueError("Expected a nonempty half-open character interval")
            object.__setattr__(self, "span", tuple(self.span))
        if (type(self.polarity) is not int or self.polarity not in (-1, 1)
                or self.time not in ("past", "current", "future")
                or self.certainty not in ("confirmed", "uncertain")
                or self.reason not in ("statement", "correction", "move", "snapshot",
                                       "withdrawal", "link", "cancel", "resolve")):
            raise ValueError("Invalid claim metadata")
        if self.op != "WRITE" and not self.asserted:
            raise ValueError("Only writes may log unconfirmed evidence")
        if type(self.evidence) not in (list, tuple):
            raise ValueError("Invalid evidence list")
        object.__setattr__(self, "evidence", tuple(self.evidence))
        for k in self.evidence + (() if self.supersedes is None else (self.supersedes,)):
            if type(k) is not int or not 1 <= k < self.seq:
                raise ValueError("Invalid back reference")

    @property
    def asserted(self):
        return self.time == "current" and self.polarity == 1 and self.certainty == "confirmed"

    @property
    def address(self):
        return self.person, self.field

    @property
    def pair(self):
        return self.source, self.field, frozenset((self.person, self.value))


class Store:
    """Local session by default. Only an explicit path enables durable history."""

    def __init__(self, path=None, *, backend=None, capacity=4096):
        if type(capacity) is not int or not 1 <= capacity <= MAX_EVENTS:
            raise ValueError("Invalid capacity")
        self.backend = backend or ("memory" if path is None else "sqlite")
        if self.backend not in ("sqlite", "xdb", "memory") or (path is None) != (self.backend == "memory"):
            raise ValueError("A durable backend needs a path, a memory store cannot have one")
        self.capacity = capacity
        self.path = None if path is None else Path(path)
        self._events = []
        self._active = {}     # (person, field) -> {speaker: Event}
        self._links = {}      # unresolved comparisons in arrival order
        self._n = 0
        self.db = None
        if self.backend == "sqlite":
            self.db = sqlite3.connect(self.path)
            try:
                self.db.execute("CREATE TABLE IF NOT EXISTS lnca_v1(seq INTEGER PRIMARY KEY, payload BLOB NOT NULL, sha TEXT NOT NULL)")
                for seq, raw, checksum in self.db.execute("SELECT * FROM lnca_v1 ORDER BY seq"):
                    if sha256(raw).hexdigest() != checksum or seq != len(self._events) + 1:
                        raise ValueError("Damaged ledger")
                    self._append(Event(**json.loads(raw)))
            except BaseException:
                self.db.close()
                raise
        elif self.backend == "xdb":
            self._stamp = self._fingerprint()
            for row in self._xdb([]):
                self._append(Event(**row))

    def close(self):
        if self.db is not None:
            self.db.close()

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.close()

    def _fingerprint(self):
        return sha256(self.path.read_bytes()).digest() if self.path.exists() else None

    def _xdb(self, new):
        # XDBService uses its storage backend in a separate offline Node process.
        # The only external program is this fixed fixture. Events go through stdin.
        script = Path(__file__).resolve().parents[1] / "fixtures/store-xdb.cjs"
        storage = json.loads(self.path.read_bytes()) if self.path.exists() else None
        result = subprocess.run(["node", str(script)], input=encode(dict(storage=storage, append=new)),
                                stdout=subprocess.PIPE, check=True, timeout=60)
        response = json.loads(result.stdout)
        if new:
            if response["events"] != json.loads(encode([asdict(e) for e in self._events] + new)):
                raise ValueError("XDB round-trip mismatch")
            with NamedTemporaryFile(dir=self.path.parent, delete=False) as tmp:
                tmp.write(encode(response["storage"]))
                tmp.flush()
                os.fsync(tmp.fileno())
            try:
                self._fresh()
                os.replace(tmp.name, self.path)
                self._stamp = self._fingerprint()
            finally:
                Path(tmp.name).unlink(missing_ok=True)
        return response["events"]

    def _fresh(self):
        if self.db is not None:
            if self.db.execute("SELECT COUNT(*) FROM lnca_v1").fetchone()[0] != len(self._events):
                raise RuntimeError("Stale ledger. Reopen the store")
        elif self.backend == "xdb" and self._fingerprint() != self._stamp:
            raise RuntimeError("Stale XDB ledger. Reopen the store")

    @property
    def events(self):
        self._fresh()
        return tuple(self._events)

    @property
    def pending(self):
        self._fresh()
        return tuple(self._links.values())

    def copy(self):
        self._fresh()
        branch = Store(capacity=self.capacity)
        branch._events = self._events.copy()
        branch._active = {k: v.copy() for k, v in self._active.items()}
        branch._links = self._links.copy()
        branch._n = self._n
        return branch

    def digest(self):
        """Hash the live facts and ordered pending requests, independent of history."""
        self._fresh()
        facts = sorted((p, f, s, e.value) for (p, f), row in self._active.items() for s, e in row.items())
        links = [(e.source, e.person, e.field, e.value) for e in self.pending]
        return sha256(encode([facts, links])).hexdigest()

    def ledger_digest(self):
        return sha256(encode([asdict(e) for e in self.events])).hexdigest()

    def _append(self, event):
        if event.seq != len(self._events) + 1:
            raise ValueError("Non-contiguous sequence")
        if event.op == "LINK":
            if event.pair in self._links or len(self._links) >= MAX_PENDING or event.person == event.value:
                raise ValueError("Unusable or over-capacity comparison")
            self._links[event.pair] = event
        elif event.op in ("CANCEL", "RESOLVE"):
            if event.pair not in self._links or event.supersedes != self._links[event.pair].seq:
                raise ValueError("Unmatched link")
            del self._links[event.pair]
        elif event.asserted:
            row = self._active.setdefault(event.address, {})
            previous = row.get(event.source)
            if event.supersedes != (previous.seq if previous else None):
                raise ValueError("Mismatched superseded record")
            if event.op == "WRITE":
                if previous is None and self._n >= self.capacity:
                    raise ValueError("Live claim capacity exceeded")
                self._n += int(previous is None)
                row[event.source] = event
            elif previous:
                del row[event.source]
                self._n -= 1
            if not row:
                del self._active[event.address]
        self._events.append(event)
        return event

    def _emit(self, op, source, person, field, value, **meta):
        event = Event(len(self._events) + 1, op, source, person, field, value, **meta)
        return self._append(event)

    def _write(self, source, person, field, value, **meta):
        previous = self._active.get((person, field), {}).get(source)
        if previous and meta.get("time", "current") == "current" and meta.get("certainty", "confirmed") == "confirmed" and meta.get("polarity", 1) == 1:
            meta["supersedes"] = previous.seq
        return self._emit("WRITE", source, person, field, value, **meta)

    def _evidence(self, person, field, source=None):
        self._fresh()
        row = self._active.get((label(person), relation(field)), {})
        if source is not None:
            return [row[source]] if label(source) in row else []
        return [row[s] for s in sorted(row)]

    def read(self, person, field, source=None):
        values = {e.value for e in self._evidence(person, field, source)}
        if len(values) > 1:
            return "Conflict"
        return next(iter(values), "Unknown")

    def inverse(self, field, value, source=None):
        """Return only supported candidates, in a deterministic order."""
        self._fresh()
        relation(field)
        label(value)
        return sorted(p for p, f in self._active if f == field and self.read(p, f, source) == value)

    def trace(self, person, fields, source=None):
        if (type(fields) not in (list, tuple) or not 1 <= len(fields) <= MAX_HOPS
                or any(relation(f) not in EDGES for f in fields[:-1])):
            raise ValueError("Expected one to six fields with traversable intermediate relations")
        relation(fields[-1])
        out = []
        for field in fields:
            value = self.read(person, field, source)
            out.append(dict(person=person, field=field, value=value,
                            sources=[e.source for e in self._evidence(person, field, source)]))
            if value in BLOCKED:
                break
            person = value
        return out

    def _settle(self):
        # Each pass removes one link or terminates. Snapshots cannot keep a cycle alive.
        while self._links:
            for link in self._links.values():
                a, b, field = link.person, link.value, link.field
                x, y = self.read(a, field), self.read(b, field)
                if "Conflict" in (x, y) or x == y == "Unknown":
                    continue
                self._emit("RESOLVE", link.source, a, field, b, reason="resolve", supersedes=link.seq)
                if "Unknown" in (x, y):
                    anchor, dest = (a, b) if y == "Unknown" else (b, a)
                    evidence = (link.seq, *(e.seq for e in self._evidence(anchor, field)))
                    self._write(link.source, dest, field, self.read(anchor, field),
                                reason="snapshot", span=link.span, evidence=evidence)
                break
            else:
                return

    def _action(self, action):
        if type(action) is not dict:
            raise ValueError("Expected a typed action")
        a = action.copy()
        version, op = a.pop("v", VERSION), a.pop("op", None)
        if type(version) is not int or version != VERSION:
            raise ValueError("Unsupported action schema")
        if op in ("CLARIFY", "STOP") and not a:
            return op
        person, field = label(a.pop("person", None)), relation(a.pop("field", None))
        source = a.pop("source", None)
        if op == "READ" and not a:
            return self.read(person, field, source)
        label(source)
        value = a.pop("value", None)
        if op in ("WRITE", "MOVE", "CORRECT") and set(a) <= {"span", "messenger", "polarity", "time", "certainty", "reason"}:
            if op != "WRITE":
                a["reason"] = "move" if op == "MOVE" else "correction"
            result = self._write(source, person, field, label(value), **a)
        elif op == "RETRACT" and set(a) <= {"span", "messenger"}:
            previous = self._active.get((person, field), {}).get(source)
            if value is not None and (previous is None or label(value) != previous.value):
                raise ValueError("Stale or mismatched retraction")
            result = self._emit(op, source, person, field, None, reason="withdrawal",
                                supersedes=previous.seq if previous else None, **a)
        elif op == "LINK" and set(a) <= {"span"}:
            result = self._emit("LINK", source, person, field, label(value), reason="link", **a)
        elif op == "CANCEL" and not a:
            pair = source, field, frozenset((person, label(value)))
            if pair not in self._links:
                raise ValueError("No pending comparison owned by this speaker")
            result = self._emit("CANCEL", source, person, field, value, reason="cancel",
                                supersedes=self._links[pair].seq)
        elif op == "COPY" and set(a) <= {"span"}:
            answer = self.read(value, field)
            if answer in BLOCKED:
                return answer
            result = self._write(source, person, field, answer, reason="snapshot",
                                 evidence=tuple(e.seq for e in self._evidence(value, field)), **a)
        else:
            raise ValueError("Unsupported action or arguments")
        self._settle()
        return result

    def apply(self, actions):
        """Apply a bounded operation batch atomically, including all inferred writes."""
        if type(actions) not in (list, tuple) or not 1 <= len(actions) <= 16:
            raise ValueError("Expected one to sixteen actions")
        branch = self.copy()
        results = [branch._action(a) for a in actions]
        if len(branch._events) == len(self._events):
            return results
        if self.backend != "memory":
            new = [asdict(e) for e in branch._events[len(self._events):]]
            if self.backend == "sqlite":
                with self.db:
                    self.db.execute("BEGIN IMMEDIATE")
                    self._fresh()
                    for row in new:
                        raw = encode(row)
                        self.db.execute("INSERT INTO lnca_v1 VALUES (?,?,?)",
                                        (row["seq"], raw, sha256(raw).hexdigest()))
            else:
                self._fresh()
                self._xdb(new)
        self._events, self._active, self._links, self._n = branch._events, branch._active, branch._links, branch._n
        return results

    def execute(self, action):
        return self.apply([action])[0]

    def write(self, source, person, field, value, **meta):
        return self.execute(dict(op="WRITE", source=source, person=person, field=field, value=value, **meta))

    def retract(self, source, person, field, value=None):
        return self.execute(dict(op="RETRACT", source=source, person=person, field=field, value=value))

    def compare(self, source, left, right, field):
        return self.execute(dict(op="LINK", source=source, person=left, field=field, value=right))

    def snapshot(self, source, person, field, anchor):
        return self.execute(dict(op="COPY", source=source, person=person, field=field, value=anchor))
