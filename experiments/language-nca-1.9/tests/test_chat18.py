"""Language gate through SoftN, cellular replay and the saved-chat boundary."""
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

import torch

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import chat
import xdb18


def evidence(event, key):
    return event["text"][slice(*event["spans"][key])]


class ChatTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "study.json"

    def test_passive_direction_and_literal_evidence(self):
        session = chat.Session()
        text = "[2008] Alice is trusted by Lance."
        session.send("Jin: " + text)
        event, = session.events
        self.assertEqual(event["text"], text)
        self.assertEqual(event["action"], ["WRITE", "S1", "P7", "trusts", "P2"])
        self.assertEqual(evidence(event, "person"), "Lance")
        self.assertEqual(evidence(event, "value"), "Alice")
        self.assertEqual(session.timeline.at(2007).read("P7", "trusts"), "Unknown")
        self.assertEqual(session.timeline.at(2008).read("P7", "trusts"), "P2")
        self.assertEqual(session.grid.read("P2", "trusts"), "Unknown")
        self.assertEqual(xdb18.apply(session.image, [])["events"], session.events)

    def test_hold_preserves_dialogue_context_and_never_calls_xdb(self):
        confirm = Mock(return_value=True)
        session = chat.Session(xdb=self.path, confirm=confirm)
        session.send("Mia: Orla lives in Perth.")
        session.send("Where does Orla live?")
        history = session.timeline, session.focus, session.last_plan, session.last_write.copy()
        before = self.path.read_bytes()
        with patch("chat.xdb18.apply") as storage:
            for text in ["Perhaps Alice lives in Sydney.", "Alice does not live in Sydney.",
                         "If Alice lives in Sydney.", "I retract that Alice might live in Perth."]:
                self.assertIn("No write", session.send("Mia: " + text)[0])
                self.assertIsNone(session.last_decision["action"])
                self.assertEqual(history, (session.timeline, session.focus, session.last_plan, session.last_write))
            storage.assert_not_called()
        self.assertEqual(self.path.read_bytes(), before)
        confirm.assert_called_once()
        rows = session.send("Mia: Actually, Hobart.")
        self.assertIn("Correction, Orla lives in Hobart.", rows[0])
        self.assertEqual(evidence(session.events[-1], "person"), "Orla")
        self.assertEqual(session.grid.read(session.registry["Orla"], "city"), "Hobart")
        rows = session.send("Mia: She likes green.")
        self.assertIn("Orla likes green.", rows[0])
        self.assertEqual(evidence(session.events[-1], "value"), "green")

    def test_registry_and_dated_retraction_across_reopen(self):
        session = chat.Session(["Orla", "Lance"], ["Tess", "Max"], xdb=self.path)
        session.send("Tess: In 2005, Orla lived in Perth.")
        session.send("Max: [2010] Orla lives in Sydney.")
        session.send("Max: [2013] I retract that Orla lives in Sydney.")
        restored = chat.Session(xdb=self.path)
        self.assertEqual(restored.registry, session.registry)
        self.assertEqual(restored.sources, session.sources)
        self.assertEqual(restored.timeline.events, session.timeline.events)
        self.assertEqual(restored.events[0]["text"], "In 2005, Orla lived in Perth.")
        self.assertEqual(evidence(restored.events[0], "value"), "Perth")
        self.assertEqual(restored.events[-1]["action"], ["RETRACT", "S1", "P7", "city", "Unknown"])
        for year, value in [(2004, "Unknown"), (2009, "Perth"), (2012, "Conflict"), (2013, "Perth")]:
            self.assertEqual(restored.timeline.at(year).read("P7", "city"), value)
        before = self.path.read_bytes()
        with self.assertRaises(ValueError):
            restored.reset()
        with self.assertRaises(ValueError):
            chat.Session(["Lance", "Orla"], xdb=self.path)
        with self.assertRaises(ValueError):
            chat.Session(sources=["Tess"], xdb=self.path)
        self.assertEqual(self.path.read_bytes(), before)
        data = json.loads(before)
        data["registry"] = {"Lance": "P7", "Orla": "P2"}
        self.path.write_text(json.dumps(data), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "registry"):
            chat.Session(xdb=self.path)

    def test_failed_or_stale_save_cannot_publish_grid(self):
        session = chat.Session(xdb=self.path)
        session.send("Mia: Orla lives in Perth.")
        first = self.path.read_bytes()
        with patch("xdb18.os.replace", side_effect=OSError("disk full")), self.assertRaises(OSError):
            session.send("Mia: Orla lives in Sydney.")
        self.assertEqual(self.path.read_bytes(), first)
        other = chat.Session(xdb=self.path)
        other.send("Mia: Orla lives in Darwin.")
        second = self.path.read_bytes()
        with self.assertRaisesRegex(ValueError, "changed"):
            session.send("Mia: Orla lives in Sydney.")
        self.assertEqual(self.path.read_bytes(), second)
        self.assertEqual(session.grid.read(session.registry["Orla"], "city"), "Perth")
        self.assertEqual(len(session.events), 1)
        self.assertEqual(session.image["count"], 1)

    def test_confirm_every_persistent_action_and_refuse_saved_demo(self):
        args = ["chat.py", "--xdb", str(self.path)]
        with patch.object(sys, "argv", args + ["--demo"]), redirect_stderr(StringIO()), self.assertRaises(SystemExit):
            chat.main()
        self.assertFalse(self.path.exists())
        inputs = ["Mia: Maybe Orla lives in Perth.", "Mia: Orla lives in Perth.", "",
                  "Mia: Alice is trusted by Lance.", "y", "Mia: I retract that Lance trusts Alice.", "no",
                  "/reset", "/quit"]
        output = StringIO()
        with patch.object(sys, "argv", args), patch("builtins.input", side_effect=inputs) as read, redirect_stdout(output):
            chat.main()
        self.assertEqual(sum("y/N" in call.args[0] for call in read.call_args_list), 3)
        self.assertIn("WRITE · Mia · Lance · trusts · Alice", output.getvalue())
        self.assertIn("Reset is disabled", output.getvalue())
        restored = chat.Session(xdb=self.path)
        self.assertEqual(len(restored.events), 1)
        self.assertEqual(restored.grid.read("P7", "trusts"), "P2")
        self.assertNotIn("Perth", self.path.read_text(encoding="utf-8"))

    def test_rejections_do_not_create_an_empty_file(self):
        session = chat.Session(xdb=self.path, confirm=lambda proposal: False)
        with patch("chat.xdb18.apply") as storage:
            session.send("Mia: Orla might live in Perth.")
            session.send("Mia: Orla lives in Perth.")
            self.assertFalse(session.last_decision["approved"])
            storage.assert_not_called()
        self.assertFalse(self.path.exists())
        self.assertIsNone(session.image)
        self.assertEqual(session.grid.nbytes, 0)


if __name__ == "__main__":
    unittest.main()
