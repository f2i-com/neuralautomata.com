"""Cross-runtime checks for the offline XDB ledger. Requires only Node and Python."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))
import xdb18


WRITE = dict(action=["WRITE", "S0", "P1", "city", "Perth"], year=2012, approved=True,
             text="Orla lives in Perth.", spans=dict(person=[0, 4], value=[14, 19]))
RETRACT = dict(action=["RETRACT", "S0", "P1", "city", "Unknown"], year=None, approved=True,
               text="I retract that Orla lives in Perth.", spans=dict(person=[15, 19], value=None))
HOLD = dict(action=None, text="Maybe Orla lives in Perth?", approved=False)


class XDBTests(unittest.TestCase):
    def test_null_actions_and_extra_fields_are_never_stored(self):
        empty = xdb18.apply(None, [HOLD])
        self.assertEqual(empty["image"]["items"], {})
        self.assertEqual(empty["events"], [])
        d = dict(WRITE, seq=900, logits=object(), gold="secret label",
                 spans=dict(WRITE["spans"], debug=True))
        result = xdb18.apply(None, [HOLD, d, {"action": None, "text": object()}, d])
        self.assertEqual(result["events"], [dict(WRITE, seq=1), dict(WRITE, seq=2)])
        for absent in ["secret label", "Maybe", "logits", "debug"]:
            self.assertNotIn(absent, json.dumps(result))
        self.assertEqual(xdb18.apply(result["image"], [HOLD]), result)
        self.assertEqual(xdb18.apply(None, []), empty)

    def test_order_and_unicode_offsets_survive_reopen(self):
        text = "🌏 Rémy is trusted by Zoë."
        relation = dict(action=["WRITE", "S3", "P11", "trusts", "P0"], year=2004,
                        text=text, spans=dict(person=[21, 24], value=[2, 6]), approved=True)
        first = xdb18.apply(None, [WRITE, relation])
        second = xdb18.apply(first["image"], [RETRACT, dict(RETRACT, spans=None)])
        self.assertEqual(second["events"], [dict(WRITE, seq=1), dict(relation, seq=2),
                                           dict(RETRACT, seq=3), dict(RETRACT, seq=4, spans=None)])
        self.assertEqual(xdb18.apply(first["image"], []), first)
        self.assertEqual(xdb18.apply(second["image"], []), second)

    def test_reject_invalid_batches(self):
        for bad in [
            None, {}, dict(WRITE, approved=False), dict(WRITE, approved=1),
            dict(WRITE, year=True), dict(WRITE, year=999), dict(WRITE, year=2012.2),
            dict(WRITE, trial=-1), dict(WRITE, trial=True), dict(WRITE, text=""),
            dict(WRITE, spans=None), dict(WRITE, spans=dict(person=[1, 4], value=[14, 19])),
            dict(WRITE, spans=dict(person=[14, 19], value=[14, 19])),
            dict(WRITE, spans=dict(person=[0, 4], value=[14, 99])),
            dict(WRITE, action=["READ", "S0", "P1", "city", "Perth"]),
            dict(WRITE, action=["WRITE", "S4", "P1", "city", "Perth"]),
            dict(WRITE, action=["WRITE", "S0", "P12", "city", "Perth"]),
            dict(WRITE, action=["WRITE", "S0", "P1", "city", "Hobart"]),
            dict(WRITE, action=["WRITE", "S0", "P1", "job", "Perth"]),
            dict(WRITE, action=["WRITE", "S0", "P1", "helps", "Perth"]),
            dict(RETRACT, approved=False),
            dict(RETRACT, action=["RETRACT", "S0", "P1", "city", "Perth"]),
        ]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                xdb18.apply(None, [WRITE, bad])

    def test_reject_damaged_images_before_append(self):
        image = xdb18.apply(None, [WRITE])["image"]
        key, value = next(iter(image["items"].items()))
        row, = json.loads(value)
        for bad in [dict(image, format="other"), dict(image, count=2),
                    dict(image, items={key: "broken"}), dict(image, items={key: value, "other": "[]"}),
                    *[dict(image, items={key: json.dumps([changed])}) for changed in [
                        dict(row, deleted=True), dict(row, id="event-100"),
                        dict(row, data=dict(row["data"], seq=2)),
                        dict(row, data=dict(row["data"], approved=False)),
                        dict(row, data=dict(row["data"], gold="secret label"))
                    ]]]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                xdb18.apply(bad, [WRITE])

    def test_one_node_call_and_one_record_per_approval(self):
        batch = [dict(WRITE, trial=i) for i in range(3000)]
        with patch("xdb18.subprocess.run", wraps=subprocess.run) as run:
            result = xdb18.apply(None, batch)
            self.assertEqual(run.call_count, 1)
        self.assertEqual(result["events"], [dict(d, seq=i + 1) for i, d in enumerate(batch)])
        rows = [row for page in result["image"]["items"].values() for row in json.loads(page)]
        self.assertEqual([r["data"] for r in rows], result["events"])
        self.assertEqual(xdb18.apply(result["image"], []), result)

    def test_file_is_opt_in_and_atomic(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "events.xdb.json"
            xdb18.apply_file(path, [HOLD])
            self.assertFalse(path.exists())
            first = xdb18.apply_file(path, [WRITE])
            original = path.read_bytes()
            self.assertEqual(xdb18.apply_file(path), first)
            with self.assertRaises(ValueError):
                xdb18.apply_file(path, [RETRACT, dict(WRITE, approved=False)])
            self.assertEqual(path.read_bytes(), original)
            with patch("xdb18.os.replace", side_effect=OSError("disk full")), self.assertRaises(OSError):
                xdb18.apply_file(path, [RETRACT])
            self.assertEqual(list(Path(folder).iterdir()), [path])
            self.assertEqual(path.read_bytes(), original)
            self.assertEqual(xdb18.apply_file(path, [RETRACT])["image"]["count"], 2)
            for corrupt in [b'null', b'{"broken"']:
                path.write_bytes(corrupt)
                with self.assertRaises(ValueError):
                    xdb18.apply_file(path, [WRITE])
                self.assertEqual(path.read_bytes(), corrupt)

    def test_classic_script_works_without_host_storage(self):
        # The browser build can read a Python image and append in a clean JS realm.
        initial = xdb18.apply(None, [WRITE])
        js = """
        const fs = require('node:fs'), vm = require('node:vm');
        const context = vm.createContext({});
        context.window = context;
        let touched = false;
        for (const key of ['localStorage', 'sessionStorage', 'fetch', 'indexedDB', '__TAURI__'])
          Object.defineProperty(context, key, {get(){ touched = true; throw Error(key) }});
        vm.runInContext(fs.readFileSync('viewer/xdb18.js', 'utf8'), context);
        const request = JSON.parse(fs.readFileSync(0, 'utf8'));
        context.window.XDB18.apply(request.image, request.decisions).then(result => {
          if (touched) throw Error('Host storage or networking was accessed');
          process.stdout.write(JSON.stringify(result));
        });
        """
        result = subprocess.run(["node", "-e", js], cwd=ROOT, check=True, encoding="utf-8",
                                input=json.dumps(dict(image=initial["image"], decisions=[HOLD, RETRACT])),
                                capture_output=True)
        saved = json.loads(result.stdout)
        self.assertEqual(saved["events"], [dict(WRITE, seq=1), dict(RETRACT, seq=2)])
        self.assertEqual(xdb18.apply(saved["image"], []), saved)


if __name__ == "__main__":
    unittest.main()
