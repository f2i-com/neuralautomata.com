"""CPU regression tests. Run from the repo root with python -B experiments/recall-six/selector/test_selector.py."""
from contextlib import redirect_stdout
import io
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import torch

from model import Selector, choose, data, objectives
from splits import dump, update_support
from train import fit
from worlds import generate


class Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.cases, cls.labels, _ = generate("train", 32)
        cls.batch = data(cls.cases, "cpu", cls.labels)

    def test_paired_support(self):
        for i in range(0, len(self.cases), 2):
            a, b = self.cases[i:i+2]
            x, y = self.labels[i:i+2]
            self.assertEqual(a["world"], b["world"])
            self.assertEqual(a["question"], b["question"])
            self.assertEqual(x["answers"], y["answers"])
            self.assertNotEqual(x["correct"], y["correct"])
            self.assertEqual(x["support"], y["support"])
            self.assertEqual(x["absent"], a["family"] == "reset")
            if x["absent"]:
                self.assertEqual(a["history"], b["history"])
                self.assertNotEqual(x["beforeReset"], y["beforeReset"])
            if a["family"] == "visible":
                self.assertGreaterEqual(len(x["support"]), 2)

    def test_absent_on_incomplete_path(self):
        windows = [dict(id=1, history=[{}], dropped=1)]
        labels = [dict(id=1, support=[0, 1])]
        label, = update_support(windows, labels)
        self.assertEqual(label["support"], [])
        self.assertTrue(label["absent"])

    def test_none_and_cap(self):
        self.assertEqual(choose([3., 3., 2.], [1, 1], 1), [])
        self.assertEqual(choose([-3., 1., 2., 3.], [6, 50, 42], 48), [0, 2])
        self.assertEqual(choose([0., 1., 1.], [25, 25], 48), [1])
        self.assertEqual(choose([1.], [], 48), [])

    def test_no_answer_side_channel(self):
        model = Selector()
        ids, meta, support, correct = self.batch
        cap = meta.shape[1] + 1
        mutated = ids.clone()
        mutated[:, cap:] = 71
        scores = model.evidence(ids[:, :cap], meta)[0]
        changed = model.rank(mutated, meta)[1]
        self.assertTrue(scores.equal(changed))
        ce, _, _ = objectives(model, (ids, meta, support, correct))
        ce.backward()
        self.assertGreater(model.scorer[0].weight.grad.abs().sum().item(), 0.)

    def test_resume(self):
        # Simulate an interruption just after a complete first epoch.
        def simulate(out, interrupted=False):
            recipe = {"epochs": 2}
            dump(out / "manifest.json", recipe)
            args = (out, recipe, self.batch, self.batch, 17, "joint", torch.device("cpu"))
            if interrupted:
                save = torch.save
                def second_fails(obj, path):
                    if len(obj["log"]) == 2:
                        raise InterruptedError()
                    save(obj, path)
                with patch.object(torch, "save", second_fails), self.assertRaises(InterruptedError):
                    fit(*args)
            return fit(*args)

        with TemporaryDirectory() as a, TemporaryDirectory() as b, redirect_stdout(io.StringIO()):
            normal, recovered = simulate(Path(a)), simulate(Path(b), True)
            for field in ["init", "best", "last", "bestEpoch"]:
                self.assertEqual(normal[field], recovered[field])
            for left, right in zip(normal["log"], recovered["log"], strict=True):
                for field in ["permutation", "updates", "train", "dev"]:
                    self.assertEqual(left[field], right[field])


if __name__ == "__main__":
    unittest.main()
