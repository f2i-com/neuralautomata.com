"""No scoring imports in lnca.store. Expected answers live in these tests and fixtures only."""
from dataclasses import asdict
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest

from lnca.store import Store, MAX_PENDING, Event

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = json.loads((ROOT / "fixtures/store-v1.json").read_text(encoding="utf-8"))


class StoreTest(unittest.TestCase):
    def test_worlds(self):
        s = Store()
        s.apply(FIXTURE["root"])
        parent, history = s.digest(), s.ledger_digest()
        for world in FIXTURE["branches"]:
            with self.subTest(world=world["id"]):
                b = s.copy()
                if world["actions"]:
                    b.apply(world["actions"])
                before = b.ledger_digest()
                self.assertEqual(b.trace(FIXTURE["start"], FIXTURE["fields"]), [
                    dict(person="Lance", field="trusts", value="Alice", sources=["Mia"]),
                    dict(person="Alice", field="city", value=world["answer"], sources=world["sources"])])
                self.assertEqual(b.ledger_digest(), before)
                self.assertEqual(b.read("Lance", "trusts"), "Alice")
                self.assertEqual(s.digest(), parent)
                self.assertEqual(s.ledger_digest(), history)
                if world["id"] in ("erased", "edited"):
                    b.write("Mia", "Alice", "city", "Perth")
                    self.assertEqual(b.digest(), parent)
                    self.assertNotEqual(b.ledger_digest(), history)

    def test_attribution(self):
        s = Store()
        msg = "Mia: Pavel told me that Lale lives in Perth."
        e = s.write("Mia", "Lale", "city", "Perth", span=[5, len(msg)], messenger="Pavel")
        self.assertEqual(e, Event(**json.loads(json.dumps(asdict(e)))))
        self.assertEqual(s.read("Lale", "city", "Mia"), "Perth")
        self.assertEqual(s.read("Pavel", "city"), "Unknown")
        self.assertEqual(s.read("Lale", "city", "Pavel"), "Unknown")
        s.write("Jin", "Lale", "city", "Sydney")
        self.assertEqual(s.read("Lale", "city"), "Conflict")
        s.retract("Pavel", "Lale", "city")
        self.assertEqual(s.read("Lale", "city"), "Conflict")
        s.retract("Mia", "Lale", "city")
        self.assertEqual(s.read("Lale", "city"), "Sydney")
        self.assertEqual(s.events[-1].supersedes, e.seq)

    def test_uncertain_past_and_negative(self):
        s = Store()
        s.write("Mia", "Alice", "city", "Sydney")
        for meta in ({"time":"past"}, {"time":"future"}, {"polarity":-1}, {"certainty":"uncertain"}):
            self.assertFalse(s.write("Mia", "Alice", "city", "Perth", **meta).asserted)
            self.assertEqual(s.read("Alice", "city"), "Sydney")
        self.assertEqual(len(s.events), 5)

    def test_snapshot_and_provenance(self):
        s = Store()
        old = s.write("Mia", "Alice", "city", "Perth")
        current = s.execute(dict(op="CORRECT", source="Mia", person="Alice", field="city", value="Sydney"))
        s.write("Mia", "Lance", "city", "Sydney")
        snap = s.snapshot("Jin", "Orla", "city", "Alice")
        moved = s.execute(dict(op="MOVE", source="Mia", person="Alice", field="city", value="Darwin"))
        self.assertEqual((current.reason, current.supersedes), ("correction", old.seq))
        self.assertEqual((moved.reason, moved.supersedes), ("move", current.seq))
        self.assertEqual(snap.evidence, (current.seq,))
        self.assertEqual(s.read("Orla", "city", "Jin"), "Sydney")
        self.assertEqual(s.snapshot("Jin", "Erin", "city", "Alice").value, "Darwin")
        self.assertEqual(s.read("Alice", "city"), "Darwin")
        self.assertEqual(s.inverse("city", "Sydney"), ["Lance", "Orla"])
        with self.assertRaises(ValueError):
            s.retract("Mia", "Alice", "city", "Sydney")

    def test_symmetric_cycle_from_either_side(self):
        for anchor in ("Rafi", "Edda"):
            s = Store()
            s.compare("Mia", "Rafi", "Edda", "follows")
            s.compare("Jin", "Edda", "Orla", "follows")
            s.compare("Jin", "Orla", "Rafi", "follows")
            self.assertEqual(len(s.pending), 3)
            s.write("Uma", anchor, "follows", "Anouk")
            self.assertFalse(s.pending)
            self.assertEqual(s.inverse("follows", "Anouk"), ["Edda", "Orla", "Rafi"])
            s.write("Uma", anchor, "follows", "Dana")
            other = "Edda" if anchor == "Rafi" else "Rafi"
            self.assertEqual(s.read(other, "follows", "Mia"), "Anouk")

    def test_contested_pending_and_withdrawal(self):
        s = Store()
        s.write("A", "Edda", "city", "Sydney")
        s.write("B", "Edda", "city", "Hobart")
        self.assertEqual(s.snapshot("C", "Orla", "city", "Edda"), "Conflict")
        s.compare("C", "Rafi", "Edda", "city")
        self.assertTrue(s.pending)
        self.assertEqual(s.read("Rafi", "city"), "Unknown")
        s.retract("A", "Edda", "city")
        self.assertFalse(s.pending)
        self.assertEqual(s.read("Rafi", "city", "C"), "Hobart")
        s.compare("A", "Orla", "Rafi", "job")
        undo = dict(op="CANCEL", source="B", person="Rafi", value="Orla", field="job")
        with self.assertRaises(ValueError):
            s.execute(undo)
        s.execute(dict(undo, source="A"))
        s.write("A", "Rafi", "job", "pilot")
        self.assertEqual(s.read("Orla", "job"), "Unknown")

    def test_routing(self):
        s = Store()
        s.write("A", "Lance", "trusts", "Alice")
        s.write("A", "Alice", "trusts", "Vera")
        s.write("A", "Dana", "trusts", "Otis")
        before = s.digest()
        self.assertEqual([r["value"] for r in s.trace("Lance", ["trusts"]*2)], ["Alice", "Vera"])
        self.assertEqual(s.digest(), before)
        s.write("A", "Lance", "trusts", "Dana")
        self.assertEqual([r["value"] for r in s.trace("Lance", ["trusts"]*2)], ["Dana", "Otis"])
        s.write("B", "Lance", "trusts", "Alice")
        self.assertEqual([r["value"] for r in s.trace("Lance", ["trusts"]*2)], ["Conflict"])
        s.write("A", "Dana", "trusts", "Lance")
        self.assertEqual(s.trace("Lance", ["trusts"]*6, "A")[-1]["value"], "Lance")
        for bad in (["trusts"]*7, [], ["city", "trusts"], ["trusts", "foo"]):
            with self.assertRaises(ValueError):
                s.trace("Lance", bad)

    def test_limits_atomic(self):
        s = Store(capacity=1)
        with self.assertRaises(ValueError):
            s.apply(FIXTURE["root"])
        self.assertFalse(s.events)
        s.compare("A", "Edda", "Rafi", "follows")
        with self.assertRaises(ValueError):
            s.write("B", "Edda", "follows", "Dana")
        self.assertTrue(s.pending)
        self.assertEqual(s.read("Edda", "follows"), "Unknown")
        for i in range(1, MAX_PENDING):
            s.compare("A", "P"+str(i), "Dest", "city")
        with self.assertRaises(ValueError):
            s.compare("A", "Rafi", "Dest", "city")
        self.assertEqual(len(s.pending), MAX_PENDING)
        s.write("A", "Dana", "job", "artist")
        s.write("A", "Dana", "job", "pilot")
        s.retract("A", "Dana", "job")
        s.write("B", "Dana", "job", "artist")
        self.assertEqual(s.read("Dana", "job"), "artist")

    def test_unsupported_and_hidden(self):
        s = Store()
        one = FIXTURE["root"][0]
        for invalid in (dict(one, op="EXEC"), dict(one, expected="Perth"), dict(one, v=2),
                        dict(one, span=[1,0]), dict(one, value="Unknown"), dict(one, source=""),
                        dict(one, field="__class__"), dict(one, polarity=True), dict(one, seq=1),
                        {"op":"READ","value":"Perth","person":"Alice","field":"city"},
                        {"op":"UNKNOWN"}, "WRITE", None):
            with self.assertRaises(ValueError):
                s.execute(invalid)
        with self.assertRaises(ValueError):
            s.apply([one]*17)
        self.assertEqual(s.apply([{"op":"CLARIFY"}, {"op":"STOP"}]), ["CLARIFY", "STOP"])
        self.assertFalse(s.events)

    def restart(self, backend):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / ("store." + backend)
            with Store(path, backend=backend) as s:
                s.apply(FIXTURE["root"])
                s.compare("Jin", "Edda", "Rafi", "follows")
                history = s.ledger_digest()
                b = s.copy()
                b.write("Jin", "Edda", "follows", "Otis")
                self.assertFalse(b.pending)
            with Store(path, backend=backend) as s:
                self.assertEqual(history, s.ledger_digest())
                self.assertEqual(len(s.pending), 1)
                self.assertEqual(s.read("Edda", "follows"), "Unknown")
                self.assertEqual(s.trace("Lance", ["trusts", "city"])[-1]["value"], "Perth")
                s.retract("Mia", "Alice", "city")
                s.write("A", "Edda", "follows", "Otis")
                history = s.ledger_digest()
            script = """
from lnca.store import Store
import sys
with Store(sys.argv[1], backend=sys.argv[2]) as s:
    print(s.ledger_digest(), s.read('Alice', 'city'), s.read('Rafi','follows'), s.read('Lance','trusts'))
"""
            out = subprocess.check_output([sys.executable, "-B", "-c", script, str(path), backend], cwd=ROOT)
            self.assertEqual(out.decode().strip(), history + " Unknown Otis Alice")

    def test_sqlite_restart(self):
        self.restart("sqlite")

    @unittest.skipUnless(os.environ.get("SOFTN_SDK"), "Optional SoftN SDK is unset")
    def test_xdb_restart(self):
        self.restart("xdb")

    def test_stale_handle_and_damaged_record(self):
        with tempfile.TemporaryDirectory() as folder:
            p = Path(folder)/"claims.sqlite"
            with Store(p) as first, Store(p) as other:
                first.apply(FIXTURE["root"])
                with self.assertRaises(RuntimeError):
                    other.read("Alice", "city")
                with self.assertRaises(RuntimeError):
                    other.retract("Mia", "Lance", "trusts")
            with sqlite3.connect(p) as db:
                db.execute("UPDATE lnca_v1 SET sha='bad' WHERE seq=1")
            db.close()
            with self.assertRaises(ValueError):
                Store(p)


if __name__ == "__main__":
    unittest.main()
