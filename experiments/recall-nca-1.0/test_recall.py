import argparse
import json
import unittest

import torch
from torch.nn import functional as F

from cells import Config, NCA, expand2, pool2
from language import encode as encode_text, lessons, metrics
from tasks import ROOT, VOCAB, curriculum, encode, probes
from train import batch, build, loss_fn, train_block


def load(path):
    return json.loads(path.read_text(encoding="utf8"))


def setUpModule():
    torch.set_num_threads(2)
    torch.manual_seed(111)


class DataTests(unittest.TestCase):
    def test_holdout(self):
        self.assertEqual(probes(), load(ROOT/"data/probes.json"))
        train, test = curriculum(False), curriculum()
        self.assertEqual(len(train["pilot"]),720)
        self.assertEqual(len(test["pilot"]),240)
        classes = [row["answer"] for row in test["pilot"]]
        self.assertEqual(len(set(classes)),4)
        self.assertTrue(all(classes.count(c)==60 for c in classes))
        test_inputs = {tuple(encode(row["text"])) for row in test["pilot"]}
        prefixes = {x[:6] for x in test_inputs}
        self.assertEqual(len(prefixes),120)
        for group in ("one","identity","pilot","triple","correction","delay","hop","paths","repeat"):
            held = {tuple(encode(r["text"])) for r in test[group]}
            for r in train[group]:
                seq = tuple(encode(r["text"]))
                self.assertNotIn(seq,held)
                for i in range(len(seq)-5):
                    self.assertNotIn(seq[i:i+6],prefixes)
        self.assertEqual(test_inputs,{tuple(encode(r["text"])) for r in test["swap"]})
        self.assertEqual(len({tuple(encode(r["text"])) for r in test["fresh"]}),16)

    def test_answers_from_paths(self):
        for split in (True,False):
            for rows in curriculum(split).values():
                for r in rows:
                    facts = {(s,p):v for s,p,v in r["facts"]}
                    obj = r["path"][0]
                    for rel in r["path"][1:]:
                        obj = facts[(obj,rel)]
                    self.assertEqual(obj,r["answer"])


class NetworkTests(unittest.TestCase):
    def test_grids_and_gradient(self):
        for size in (4,8,16,32):
            for i,k in enumerate((1,3,4,8)):
                cfg = Config(len(VOCAB),size=size,width=5,rules=k,steps=2,
                             neighbours=(4,8,24,4)[i],coarse=(i==3))
                net = NCA(cfg)
                x = torch.randint(cfg.vocab,(2,3))
                state, gates = net.step(x[:,0], net.initial(2))
                for tensor, mix in zip(state,gates):
                    self.assertLessEqual(float(tensor.detach().abs().max()),1)
                    torch.testing.assert_close(mix.sum(-1),torch.ones_like(mix[...,0]))
                loss_fn(net,x,torch.tensor([0,1]),True).backward()
                for p in net.parameters():
                    self.assertIsNotNone(p.grad)
                    self.assertTrue(torch.isfinite(p.grad).all())
                for field in (net.fast,net.slow):
                    s = torch.randn(1,field.size**2,5)
                    ref = s.reshape(1,field.size,field.size,5).permute(0,3,1,2)
                    r = 2 if cfg.neighbours == 24 else 1
                    kernel = torch.ones(2*r+1,2*r+1)
                    kernel[r,r] = 0
                    if cfg.neighbours == 4:
                        kernel[::2,::2] = 0
                    ref = F.conv2d(ref,kernel.repeat(5,1,1,1)/cfg.neighbours,padding=r,groups=5)
                    torch.testing.assert_close(field.local(s),ref.flatten(2).transpose(1,2))

    def test_locality(self):
        cfg = Config(len(VOCAB),corner=True)
        net = NCA(cfg)
        s, _ = net.step(torch.tensor([1,2]),net.initial(2))
        for tick in range(6):
            delta = (s[0][0]-s[0][1]).abs().sum(1)
            for idx in range(16):
                if idx//4+idx%4 > tick:
                    self.assertEqual(float(delta[idx].detach()),0)
            s, _ = net.step(None,s)
        self.assertFalse(torch.equal(s[0][0,-1],s[0][1,-1]))
        small = torch.randn(2,4,6)
        torch.testing.assert_close(pool2(expand2(small,4),4),small)

    def test_recurrent_and_causal(self):
        net = NCA(Config(len(VOCAB), outputs=len(VOCAB)))
        x = torch.randint(len(VOCAB),(3,9))
        before = net(x,sequence=True)
        s = net.initial(3)
        for token in x[:,:5].T:
            s, _ = net.step(token,s)
        torch.testing.assert_close(net(x[:,5:],state=s),before[:,-1])
        x[:,5:] = 0
        torch.testing.assert_close(net(x,sequence=True)[:,:5],before[:,:5])
        slept = net.sleep(s)
        self.assertTrue(torch.equal(s[0],slept[0]))
        self.assertTrue(torch.equal(slept[1],net.sleep((s[0]*0,s[1]))[1]))

    def test_optimizer(self):
        net = NCA(Config(len(VOCAB)))
        opt = torch.optim.AdamW(net.parameters(),lr=.01)
        orig = [p.detach().clone() for p in net.parameters()]
        data = batch(probes(False)["pilot"],"cpu")
        train_block(net,opt,data,torch.randint(720,(8,16)),True,False)
        self.assertTrue(all(not torch.equal(prev,now) for prev,now in zip(orig,net.parameters())))


class CheckpointTests(unittest.TestCase):
    @torch.no_grad()
    def test_all_fact_checkpoints(self):
        x,y = batch(probes()["pilot"],"cpu")
        for path in (ROOT/"runs").glob("*/*.json"):
            if path.stem.startswith("language") or not path.with_suffix(".pt").exists():
                continue
            report = load(path)
            with self.subTest(checkpoint=path):
                if report["config"]:
                    model = NCA(Config(**report["config"]))
                else:
                    model = build(report["model"],argparse.Namespace())
                model.load_state_dict(torch.load(path.with_suffix(".pt"),weights_only=True,map_location="cpu"))
                model.eval()
                logits = torch.cat([model(z) for z in x.split(64)])
                self.assertEqual(int((logits.argmax(-1)==y).sum()),report["scores"]["pilot"]["correct"])
                self.assertEqual(sum(p.numel() for p in model.parameters()),report["params"])

    @torch.no_grad()
    def test_word_checkpoints(self):
        for path in (ROOT/"runs").glob("*/language-*.json"):
            report = load(path)
            if report["options"].get("extra"):
                continue
            model = NCA(Config(**report["config"])).eval()
            test = encode_text(lessons(True),report["vocab"],"cpu")
            for stage in report["stages"]:
                key = stage["task"]
                checkpoint = path.parent / f"{key}-{report['seed']}.pt"
                model.load_state_dict(torch.load(checkpoint,weights_only=True,map_location="cpu"))
                got = metrics(model,test[key])
                self.assertAlmostEqual(got["nll"], stage["test"][key]["nll"], places=5)


if __name__ == "__main__":
    unittest.main()
