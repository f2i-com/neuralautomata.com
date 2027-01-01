"""Language 1.6 structural checks using only synthetic training rows and demo text."""
import base64
from collections import Counter
from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import torch

import reader16
import roles15
from chat import Session
from wording16 import role_stream as stream
from lnca.io import digest
from reader15 import Reader15
from syntax13 import EDGES, GOAL, GOALS, LABELS, Lexicon


class Language16Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.addClassCleanup(torch.set_num_threads, torch.get_num_threads())
        cls.addClassCleanup(torch.set_rng_state, torch.get_rng_state())
        torch.set_num_threads(2)
        cls.lex = Lexicon()
        cls.base = Reader15(features=cls.lex)
        cls.reader = reader16.Reader16(features=cls.lex)
        cls.names = {"Lance": "P1", "Orla": "P2"}
        cls.question = "Find the person helped by the one Lance trusts. Where does that person live?"
        cls.past = "What city was home to the person helped by the one Lance trusts in 2012?"

    def test_zero_extension_reproduces_parent(self):
        records = self.lex.extract([(q, self.names) for q in ("Who trusts Lance?", self.question)])
        x = self.lex.matrix(records)
        from policy14 import Reader14
        original = Reader14(features=self.lex).tagger.model
        for extended in (False, True):
            with self.subTest(extended=extended):
                head = roles15.Context(extended)
                missing, extra = head.load_state_dict(original.state_dict(), strict=False)
                self.assertEqual(missing, ["wide.weight"] if extended else [])
                self.assertFalse(extra)
                torch.testing.assert_close(head(x), original(x))

    @torch.no_grad()
    def test_wide_offsets_and_padding(self):
        # Route a single channel through the four offsets with distinguishable gains.
        head = roles15.Context(True)
        for p in head.parameters():
            p.zero_()
        head.word.weight[0, 0] = 1
        head.wide.weight[0, ::96] = torch.tensor([2., 3., 4., 5.])
        head.output.weight[0, 0] = 1
        x = torch.zeros(1, 9, head.word.in_features)
        x[:, :, -1] = 3
        x[0, 4, 0] = 1
        expected = torch.tensor([5., 3., 0., 0., 1., 0., 0., 2., 4.])
        torch.testing.assert_close(head(x)[0, :, 0], expected)
        x[0, 4, -1] = 0
        self.assertFalse(head(x).any())

    def test_role_training_inputs_match_runtime(self):
        rows = list(stream(11, 128))
        (bank, ids, flags, labels), counts = roles15.prepare(self.lex, 11, len(rows), "cpu", stream)
        records = self.lex.extract([(q, reg) for q, reg, _, _ in rows])
        self.assertEqual(counts, Counter(len(row[2]) for row in rows))
        self.assertEqual(set(counts), set(range(6)))
        self.assertTrue(torch.equal(torch.cat([bank[ids], flags], -1), self.lex.matrix(records)))
        self.assertTrue(torch.equal(ids == 0, labels == -100))
        for (_, _, fields, marks), y in zip(rows, labels, strict=True):
            self.assertEqual(y[:len(marks)].tolist(), marks)
            self.assertEqual([GOALS[k-GOAL] for k in marks if k >= GOAL], fields[-1:])
            if fields:
                links = [LABELS[k].removeprefix("prefix:") for k in marks if 2 <= k < GOAL]
                self.assertCountEqual(links, fields[:-1])
                self.assertTrue(set(links) <= set(EDGES))

    def temporary_root(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        (root / "weights").mkdir()
        self.enterContext(redirect_stdout(StringIO()))
        return root

    def test_role_update_and_checkpoint(self):
        root = self.temporary_root()
        data, counts = roles15.prepare(self.lex, 11, 16, "cpu", stream)
        base = self.base.tagger.model.state_dict()
        with patch.object(roles15, "ROOT", root):
            with self.assertRaises(ValueError):
                roles15.fit(11, "context16", base, data, counts, "cpu", steps=3)
            roles15.fit(11, "context16", base, data, counts, "cpu", steps=1)
            updated = roles15.load_head("context16-11")
        self.assertFalse(updated.training)
        self.assertTrue(updated.wide.weight.any())
        info = json.loads((root / "results/fit-context16-11.json").read_bytes())
        self.assertEqual(info["batch"], 16)
        self.assertEqual(info["loss"][0][0], 1)
        self.assertEqual(info["sha"], digest(root / "weights/context16-11.npz"))

    def test_reader_keeps_precedence_and_independent_controls(self):
        for role, gate in (("parent", "parent"), ("parent", reader16.GATE),
                           (reader16.ROLE, "parent")):
            model = reader16.Reader16(role, gate, features=self.lex)
            self.assertIs(model.features, self.lex)
            expected_tagger = self.base if role == "parent" else self.reader
            expected_gate = self.base if gate == "parent" else self.reader
            for got, expected in ((model.pair, self.base.pair),
                                  (model.tagger.model, expected_tagger.tagger.model),
                                  (model.support, expected_gate.support)):
                self.assertFalse(got.training)
                torch.testing.assert_close(got.state_dict(), expected.state_dict(), rtol=0, atol=0)

    def test_candidate_is_distinct_from_permission_to_read(self):
        current, past = self.reader.details([(q, self.names) for q in (self.question, self.past)])
        self.assertEqual(current["plan"], ("P1", ["trusts", "helps", "city"]))
        self.assertEqual(sorted(t["step"] for t in current["tags"] if t["step"]), [1, 2, 3])
        self.assertEqual(past["candidate"], current["plan"])
        self.assertTrue(past["rejected"])
        self.assertIsNone(past["plan"])
        self.assertFalse(any(t["step"] for t in past["tags"]))
        with patch.object(self.reader, "threshold", 0):
            row = next(self.reader.details([(self.past, self.names)]))
        self.assertEqual(row["plan"], past["candidate"])

    def test_gate_cannot_override_structure(self):
        with patch.object(self.reader, "threshold", 0):
            rows = self.reader.details([(q, self.names) for q in
                (self.question, "Who trusts Lance and Orla?", "Where does she live?")], limit=2)
            for row in rows:
                self.assertFalse(row["rejected"])
                self.assertIsNone(row["candidate"])
                self.assertIsNone(row["plan"])
                self.assertFalse(any(tag["step"] for tag in row["tags"]))

    def test_direction_and_batch_boundaries(self):
        questions = ["Who trusts Lance?", self.question, "Who is trusted by Lance?"]
        expected = [("P1", ["inverse:trusts"]), ("P1", ["trusts", "helps", "city"]),
                    ("P1", ["trusts"])]
        rows = list(self.reader.details([(q, self.names) for q in questions] * 44))
        self.assertEqual([row["plan"] for row in rows], expected * 44)
        self.assertEqual([len(row["comparisons"]) for row in rows], [0, 3, 0] * 44)

    def test_terminal_cannot_become_an_intermediate_read(self):
        items = [("What city does the person Lance trusts live in?", self.names)]
        self.assertEqual(self.reader.infer(items)[0][0], ("P1", ["trusts", "city"]))
        # Force a vote for the earlier token, which is the attribute in this prompt.
        with patch.object(self.reader.pair, "forward", return_value=torch.ones(1)):
            row = next(self.reader.details(items))
        self.assertFalse(row["rejected"])
        self.assertEqual(row["tags"][row["order"][0]]["role"], "target")
        self.assertIsNone(row["candidate"])
        self.assertIsNone(row["plan"])

    def test_explicit_name_with_punctuation_overrides_focus(self):
        session = Session()
        session.focus = session.registry["Orla"]
        session.send("Start with Lance. Find the person helped by the one he trusts. Where does that person live?")
        self.assertEqual(session.last_plan, (session.registry["Lance"], ["trusts", "helps", "city"]))
        with patch.object(session.grid, "trace") as trace:
            session.send(self.past)
            trace.assert_not_called()
        self.assertEqual(session.last_year,2012)
        self.assertEqual(session.last_trace[-1]["value"],"Unknown")

    def test_export_matches_loaded_weights(self):
        payload = reader16.export().decode()
        cfg = json.loads(payload.removeprefix("window.HEADS16=").removesuffix(";\n"))
        self.assertEqual((cfg["role"], cfg["gate"], cfg["cutoff"]),
                         (reader16.ROLE, reader16.GATE, self.reader.threshold))
        for key, model in (("roles", self.reader.tagger.model), ("support", self.reader.support)):
            self.assertEqual(set(cfg[key]), set(model.state_dict()))
            for name, tensor in model.state_dict().items():
                self.assertEqual(base64.b64decode(cfg[key][name], validate=True),
                                 tensor.numpy().astype("<f4").tobytes())
