"""Structural and streaming regression tests."""
from pathlib import Path
import unittest
import torch
from model import codes, edges, load_model
from stream import Memory
from train import examples

ROOT=Path(__file__).resolve().parent


class Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)

    def test_inputs(self):
        self.assertTrue(torch.equal(codes() @ codes().T,torch.eye(16)))
        rows,y=examples(1,512)
        for seq,label in zip(rows.tolist(),y.tolist()):
            xs=[n for n in seq if n!=21]
            names=xs[:-2:3]
            self.assertFalse(0 in names and 1 in names)
            self.assertTrue(max(names)<6 and len(set(names))<=4)
            self.assertEqual(dict(zip(names,xs[2:-2:3]))[xs[-2]]-16,label)
            self.assertTrue(all(v==20 for v in xs[1::3]))

    def test_links(self):
        a=edges()
        self.assertEqual(a.count_nonzero(),24)
        for dest,src in a.nonzero().tolist():
            self.assertTrue(dest-src==4 or (dest-src==1 and dest//4==src//4))
        self.assertEqual(float(torch.linalg.matrix_power(a,5)[-1,0]),0.)
        self.assertEqual(float(torch.linalg.matrix_power(a,6)[-1,0]),1.)

    @torch.inference_mode()
    def test_arrival_and_wall(self):
        net=load_model(ROOT/'runs/primary/seed-1.pt')
        first=torch.tensor([[0,20,16,1,20,17,0,20]])
        second=first.clone()
        second[0,-2]=1
        self.assertTrue(torch.equal(net(first,blanks=4),net(second,blanks=4)))
        self.assertFalse(torch.equal(net(first,blanks=5),net(second,blanks=5)))
        for mode in [dict(cut=True),dict(wall=True)]:
            self.assertTrue(torch.equal(net(first,**mode),torch.zeros(1,4)))
        # Erasure removes facts, but the question itself still enters a fresh grid.
        self.assertTrue(torch.equal(net(first,erase=True),net(first[:,-2:])))

    @torch.inference_mode()
    def test_geometry(self):
        # The distributed representation is invariant under a rotation of all
        # identity vectors, provided they stay mutually orthonormal.
        net=load_model(ROOT/'runs/primary/seed-1.pt')
        x=torch.tensor([[1,20,17,4,20,18,1,20,19,4,20]])
        book=net.vocab.clone()
        rot,_=torch.linalg.qr(torch.randn(16,16,generator=torch.Generator().manual_seed(13)))
        book[:16,:16]=book[:16,:16] @ rot
        torch.testing.assert_close(net(x),net(x,book=book),atol=2e-5,rtol=2e-5)

    def test_repeated_reads(self):
        mem=Memory()
        truth={'Will':'red','Bill':'blue','Theo':'green','Jude':'gold'}
        for person,col in truth.items():mem.tell(person,col)
        for i in range(128):
            name=list(truth)[i%4]
            if i%8==0 and i:
                truth[name]='green' if truth[name]=='red' else 'red'
                mem.tell(name,truth[name])
            p=mem.ask(name)
            self.assertEqual(max(p,key=p.get),truth[name])
        before=tuple(t.clone() for t in mem.state)
        mem.ask('Will',advance=False)
        self.assertTrue(all(torch.equal(a,b) for a,b in zip(mem.state,before)))
        mem.reset()
        self.assertTrue(all(not t.any() for t in mem.state))


if __name__=='__main__':
    unittest.main()
