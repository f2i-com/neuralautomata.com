"""Local regression tests. No GPU or browser required."""
import unittest
import random
import torch
from model import load_model, EMPTY
from stream import Memory, DEFAULT, utterance
from train import ALLOWED, dataset, label, evidence
from challenge import scenarios
from audit import answer as oracle
from dialogue import session


class GridTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.net=load_model(DEFAULT)

    def test_held_out(self):
        x,y=dataset(21,512)
        for turns,z in zip(x.tolist(),y.tolist()):
            for a,p,r,v in turns:
                if a!=8:self.assertIn((p,r),ALLOWED)
                self.assertTrue(v<8 or v>=16)
            self.assertEqual(z,oracle(turns))
        self.assertEqual(len(ALLOWED),24)
        self.assertEqual(tuple(evidence(x).shape),(512,2,20))

    def test_distraction_labels(self):
        for start,gap,q,labels,end in zip(*scenarios()):
            p,r=q[1:3]
            self.assertEqual(len(gap),512)
            self.assertTrue(all(s>=4 or [who,which]!=[p,r] for s,who,which,_ in gap))
            history=start+gap
            self.assertEqual(labels[0],oracle(start+[q]))
            for i,j in enumerate([0,1,2,3,5]):
                self.assertEqual(labels[i],oracle(history+end[:j]+[q]))
            self.assertEqual(labels[0],label(history,p,r))
        for seed in range(61900,61916):
            history,y=session(seed)
            self.assertEqual(y,[oracle(history[:j+1]) for j,t in enumerate(history) if t[0]==5])

    @torch.no_grad()
    def test_keys_and_symmetry(self):
        k=self.net.keys.flatten(0,1)
        torch.testing.assert_close(k@k.T,torch.eye(64))
        x,_=dataset(89,17)
        torch.testing.assert_close(self.net(x),self.net.diagonal(x))
        # Apply a random, consistent reassignment of all identity and object IDs.
        gen=random.Random(77)
        perm=gen.sample(range(16),16)+gen.sample(range(16,20),4)+[20,21]
        rel=[0]+gen.sample([1,2,3],3)
        y=x.clone()
        y[:,:,1]=torch.tensor(perm)[x[:,:,1]]
        y[:,:,2]=torch.tensor(rel)[x[:,:,2]]
        y[:,:,3]=torch.tensor(perm)[x[:,:,3]]
        torch.testing.assert_close(self.net(x),self.net(y)[:,perm])

    @torch.no_grad()
    def test_hops(self):
        x=torch.tensor([[[0,13,3,14],[5,13,r,20]] for r in (3,1)])
        for steps in range(6):
            # Compare the same batch position. Different positions can round
            # differently in the CPU linear layer even with identical inputs.
            z=self.net(x[:1],blanks=steps)
            self.assertTrue(torch.equal(z,self.net(x[1:],blanks=steps)))
        self.assertEqual(self.net(x).argmax(1).tolist(),[14,20])
        for flag in ['wall','cut','erase']:
            self.assertEqual(self.net(x,**{flag:True}).argmax(1).tolist(),[20,20])

    @torch.no_grad()
    def test_probes(self):
        start,gap,q,_,_=scenarios()
        x=torch.tensor([a+g[:32]+[b] for a,g,b in zip(start[:12],gap,q)])
        state=self.net.initial(len(x))
        for token in self.net.encode(x).unbind(1):
            state=self.net.step(state,token)
        for _ in range(6):state=self.net.step(state)
        torch.testing.assert_close(self.net.output(state),self.net(x))
        self.assertFalse(bool(self.net.encode(torch.tensor([EMPTY])).any()))

    def test_stream(self):
        m=Memory()
        self.assertEqual(m.answer('Zara','trusts'),'Unknown')
        m.report('A','Zara','trusts','Jude')
        m.report('B','Zara','trusts','Iris')
        m.report('A','Zara','helps','Theo')
        m.report('B','Zara','likes','green')
        m.report('A','Zara','follows','Kai')
        for _ in range(12):
            for act in ('Maybe','Jokes','Chat'):
                m.aside(act,'Zara','trusts','Jude')
            self.assertEqual(m.answer('Zara','trusts'),'Conflict')
            self.assertEqual(m.answer('Zara','helps'),'Theo')
        m.retract('A','Zara','trusts')
        self.assertEqual(m.answer('Zara','trusts'),'Iris')
        m.report('B','Zara','trusts','Ava')
        self.assertEqual(m.answer('Zara','trusts'),'Ava')
        m.retract('B','Zara','trusts')
        self.assertEqual(m.answer('Zara','trusts'),'Unknown')
        self.assertEqual(m.answer('Zara','likes'),'green')
        self.assertEqual(m.answer('Zara','follows'),'Kai')
        m.reset()
        self.assertEqual(m.answer('Zara','likes'),'Unknown')

    def test_invalid(self):
        for bad in [('Maybe','Bill','likes','Will'),('C says','Bill','likes','gold'),
                    ('A retracts','Bill','helps','Kai'),('A says','Bill','follows','gold'),
                    ('Chat','Bob','likes','red'),('Asks','Bill','knows',None)]:
            with self.assertRaises(ValueError):utterance(*bad)


if __name__=='__main__':unittest.main()
