"""Synthetic-only corpus and language checks. No external network or checkpoint."""
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import json
import random
import re

from lnca import corpus as c


class TestCorpus(TestCase):
    cases = json.loads((c.ROOT / "fixtures/wiki.json").read_text(encoding="utf8"))

    def test_titles_subsections_and_unwrapped_rows(self):
        errors = []
        docs = list(c.reconstruct(self.cases["rows"], errors))
        self.assertEqual(errors, [])
        self.assertEqual([(i, j) for i,j,_ in docs], [(1,8),(8,12)])
        self.assertIn("trip took 4 days", "".join(docs[0][2]))
        self.assertEqual("".join(docs[1][-1]), "".join(self.cases["rows"][8:]))

    def test_malformed(self):
        errors = []
        docs = list(c.reconstruct(["orphan", "= Test =\n", None, "= Good =\n", "Hello"], errors))
        self.assertEqual(len(errors), 3)
        self.assertEqual(docs[0][0], 3)
        self.assertEqual(len(docs), 1)

    def test_overlap(self):
        index = c.Overlap()
        line = "I spent four nights walking slowly past our old home with the dogs in the park"
        index.insert("test:0", [line])
        self.assertEqual(index.first_match([line.lower()])["kind"], "exact")
        self.assertEqual(index.first_match([line.replace("four", "five")])["kind"], "near")
        self.assertIsNone(index.first_match(["No overlap"]))
        self.assertIsNone(index.first_match([line[:23]]))

    def test_transform(self):
        for story, seed in self.cases["stories"]:
            for arm in ("raw","swapped","syntax"):
                view, mapping = c.transform(story,arm,"train:1",seed)
                self.assertEqual((view,mapping),c.transform(story,arm,"train:1",seed))
                rebuilt = story
                for a,b,value in reversed(mapping):
                    rebuilt = rebuilt[:a] + value + rebuilt[b:]
                self.assertEqual(view, rebuilt)
        text, seed = self.cases["stories"][0]
        a = c.transform(text,"swapped","train:0",seed)[0]
        self.assertNotEqual(a,c.transform(text,"swapped","train:0",seed,1)[0])
        self.assertEqual(a.split()[0],a.split()[8])
        self.assertEqual(a.split()[7],a.split()[-1])
        text, seed = self.cases["stories"][1]
        years = [int(n) for n in re.findall(r"\b\d{4}\b", c.transform(text,"swapped","t",seed)[0])]
        self.assertEqual(years[1] - years[0],12)
        self.assertRaises(ValueError,c.transform,text,"other","t",seed)

    def test_privacy_and_shards(self):
        with TemporaryDirectory() as tmp, patch.object(c,"CACHE",Path(tmp)):
            rng = random.Random(71)
            txt = " ".join("".join(rng.choices("abcdefghijklmnopqrstuvwxyz",k=9)) for _ in range(6500))
            tok = c.byte_bpe([txt])
            tok.save(str(c.CACHE / "tokenizer.json"))
            raw = txt.encode("utf8")
            (c.CACHE / "train.utf8").write_bytes(raw)
            data = {"train":[["train:1",0,len(raw),1,2,len(txt.split()),c.sha256(raw).hexdigest()]]}
            c.atomic(c.CACHE / "documents.json",data)
            before = next(c.iter_docs("train","raw",11))[1].tolist()
            c.shard("train",data,tok)
            after = next(c.iter_docs("train","raw",11))[1].tolist()
            self.assertEqual(before, after)
            self.assertEqual(c.trace_span("train:1",0,3)["original"],tok.decode(after[:3]))
            (c.CACHE / "train-0000.mask").write_bytes(b"bad")
            with self.assertRaises(ValueError):
                next(c.iter_docs("train","raw",11))

    def test_independent_protocol(self):
        from eval.language import questions, preference
        pairs = list(questions())
        self.assertEqual(len(pairs),96)
        self.assertEqual(len({p["frame"] for p in pairs}),12)
        self.assertTrue(all(p["good"] != p["foil"] for p in pairs))
        self.assertEqual(preference(3.,3.),.5)
        self.assertEqual(preference(2.,3.),1.)


    def test_no_prefix_or_padding_loss(self):
        import torch
        from eval.language import vectors

        class Echo:
            def __call__(self, words):
                return words

            def logits(self, words):
                return torch.nn.functional.one_hot(words,num_classes=5).float()

        scores = vectors([([1,2,3],[-100,-100,3]),([3],[3]),([3],[2])], Echo())
        self.assertAlmostEqual(scores[0],scores[1],places=6)
        self.assertAlmostEqual(scores[2]-scores[1],1.,places=6)

    def test_language_pairing_rejects_different_evidence(self):
        from eval.language_pairs import pair
        a = {"summary":dict(tokenizer="t",protocol="p",articles=1,tokens=5,
                            split="validation",phase=1),
             "articles":{"one":[1.,5]}}
        with self.assertRaises(ValueError):
            pair(a,dict(a,articles={"two":[1.,5]}))
