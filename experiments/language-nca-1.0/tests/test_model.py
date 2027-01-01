import tempfile,unittest,torch,ast
from pathlib import Path
from lnca.model import Model,census
from lnca.tokens import ROOT,I
from lnca.train import run
from lnca.runtime import load
from lnca.jobs import plan,budget
from lnca.grid import choices

class Architecture(unittest.TestCase):
    def setUp(self):
        torch.set_num_threads(2)
        torch.manual_seed(11)

    def test_census(self):
        self.assertEqual(len(list(census())),7)
        self.assertEqual(len(plan('main')),42)
        self.assertEqual(sum(sum(budget(j)) for j in plan('main')),5_376_000_000)

    def test_causal_and_tied(self):
        m=Model()
        a=torch.tensor([[5,8,15,45],[5,8,78,60]])
        x=m(a)
        torch.testing.assert_close(x[0,:2],x[1,:2])
        torch.testing.assert_close(m.logits(x),x@m.emb.weight.T)

    def test_locality(self):
        m=Model()
        h=torch.randn(2,96,requires_grad=True)
        state=m.step(None,h,4)
        self.assertTrue(torch.equal(state[0,3,3],state[1,3,3]))
        state=m.step(None,h,7)
        self.assertFalse(torch.equal(state[0,3,3],state[1,3,3]))
        state[:,3,3].sum().backward()
        self.assertGreater(float(h.grad.abs().sum()),0)
        self.assertRaises(ValueError,m.step,None,h,0)

    def test_restart(self):
        with tempfile.TemporaryDirectory() as root:
            a,b=Path(root)/'a',Path(root)/'b'
            opts=dict(device='cpu',profile='smoke',batch_tokens=256)
            run(**opts,folder=a)
            run(**opts,folder=b,max_steps=5)
            run(**opts,folder=b)
            weights=load(a).state_dict()
            other=load(b).state_dict()
            for k,w in weights.items():self.assertTrue(torch.equal(w,other[k]),k)

    def test_evaluator_separate(self):
        for path in (ROOT/'lnca').glob('*.py'):
            for n in ast.walk(ast.parse(path.read_text(encoding='utf8'))):
                if isinstance(n,ast.ImportFrom):
                    self.assertFalse((n.module or '').startswith('eval'))
                if isinstance(n,ast.Import):
                    self.assertFalse(any(a.name.startswith('eval') for a in n.names))
        self.assertEqual(choices(['READ','P0']+['trusts']*6),['STOP'])
