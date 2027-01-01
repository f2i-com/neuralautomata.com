"""Structural tests for the communication and retention claims."""
import torch
import unittest

from corner import Config, Corner, WORDS, cases, metrics
from trial import load_model, reset_fast


class TestCorner(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        torch.manual_seed(19)

    def test_split(self):
        for split,count in (("pilot",240),("names",192)):
            x,y = cases(True,split)
            a,b = cases(False,split)
            self.assertEqual(len(x),count)
            self.assertEqual(len(a)+len(x),960)
            self.assertEqual(len(set(map(tuple,torch.cat((a,x)).tolist()))),960)
            self.assertTrue(torch.equal(x[::2,:6],x[1::2,:6]))
            self.assertTrue(torch.equal(y,torch.where(x[:,0]==x[:,6],x[:,2],x[:,5])-6))
            if split=="names":
                pairs = lambda xx: {tuple(sorted(row)) for row in xx[:,[0,3]].tolist()}
                self.assertFalse(pairs(a)&pairs(x))
            blind = metrics(torch.eye(4)[x[:,5]-6],x,y)
            self.assertEqual(blind["accuracy"],.6 if split=="pilot" else .625)
            self.assertEqual(blind["paired"],0)
            self.assertEqual(metrics(torch.eye(4)[y],x,y)["all_four"],1)

    def test_only_reader(self):
        model = Corner(Config())
        a = model.initial(1)
        b = [torch.randn_like(t) for t in a]
        for t in b[:2]:
            t[:,-1] = 0
        self.assertTrue(torch.equal(model.read(a),model.read(b)))

    @torch.no_grad()
    def test_reach_and_symmetry(self):
        x,_ = cases(True)
        for name in ("single","multi","dual1","dual"):
            model,_ = load_model("matched", name, 1)
            a,b = model.initial(1),model.initial(1)
            distances = torch.arange(16)//4+torch.arange(16)%4
            for tick in range(1,16):
                a,ga = model.step(a, x[0:1,tick-1] if tick<=8 else None)
                b,gb = model.step(b, x[1:2,tick-1] if tick<=8 else None)
                torch.testing.assert_close(ga.sum(-1),torch.ones_like(ga[...,0]))
                for f,g in zip(a,b):
                    if f is None:
                        continue
                    unreachable = distances > tick-7
                    self.assertTrue(torch.equal(f[:,unreachable],g[:,unreachable]))
                    # Normalized north/west means are symmetric along each
                    # anti-diagonal. The first setting can collapse to a chain.
                    for d in range(7):
                        v = f[:,distances==d]
                        torch.testing.assert_close(v,v[:,0:1].expand_as(v),atol=3e-5,rtol=1e-5)
                if tick == 13:
                    self.assertFalse(torch.equal(model.read(a),model.read(b)))

    @torch.no_grad()
    def test_facts_meet_only_at_reader(self):
        model,_ = load_model("spatial","dual1",1)
        x,_ = cases(True)
        x = x[:1].repeat(3,1)
        x[1,2] = 6+(x[0,2]-6+1)%4
        x[2,5] = 6+(x[0,5]-6+1)%4
        st = model.initial(3)
        for tick, ids in enumerate(list(x.T)+[None]*7):
            src = model.east if tick<3 else model.south if tick<6 else model.source
            st,_ = model.step(st,ids,source=src)
            for tensor in st:
                for row,allowed in ((1,torch.arange(16)%4==3),(2,torch.arange(16)//4==3)):
                    torch.testing.assert_close(tensor[row,~allowed], tensor[0,~allowed],atol=1e-5,rtol=1e-5)
        output = model.read(st)
        torch.testing.assert_close(output,model(x))
        self.assertTrue(all(not torch.equal(output[0],v) for v in output[1:]))

    def test_slow_path_gradient(self):
        x,y = cases(False)
        model = Corner(Config())
        out = model(x[:16],gap=6,interrupt=reset_fast)
        torch.nn.functional.cross_entropy(out,y[:16]).backward()
        for p in (model.slow.update.weight,model.fast.update.weight,model.send.weight,model.embedding.weight):
            self.assertTrue(torch.isfinite(p.grad).all())
            self.assertGreater(float(p.grad.abs().sum()),0)
        self.assertEqual(len(WORDS),len(model.embedding.weight))


if __name__ == "__main__":
    unittest.main()
