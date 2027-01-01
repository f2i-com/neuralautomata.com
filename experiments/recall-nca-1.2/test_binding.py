"""Unit tests for the split, representation and one-hop communication."""
from itertools import combinations
import unittest

import torch

from binding import Binding, FOLDS, MODELS, codes, data, table
from train import score
from stress import triples


class TestBinding(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        torch.manual_seed(42)

    def test_split(self):
        all_pairs = set()
        all_rows = set()
        for f,excluded in enumerate(FOLDS):
            train,_ = data(f,False)
            test,y = data(f,True)
            self.assertEqual((len(train),len(test)), (768,192))
            names = lambda x:{tuple(sorted((a,b))) for a,_,_,b,*_ in x.tolist()}
            self.assertEqual(names(test),set(excluded))
            self.assertTrue(names(train).isdisjoint(names(test)))
            all_pairs.update(excluded)
            all_rows.update(map(tuple,test.tolist()))
            self.assertEqual(int((test[:,2]-6==y).sum()),120)
            ok = score(torch.eye(4)[y],test,y)
            self.assertEqual((ok['pairs'],ok['four'],ok['eight']),(72,36,18))
        self.assertEqual(all_pairs,set(combinations(range(6),2)))
        self.assertEqual(len(all_rows),960)

    def test_code_geometry(self):
        for kind,n in [('shared',1),('varied',3),('unique',15)]:
            book = codes(kind)
            self.assertEqual(tuple(book.shape),(6,8))
            self.assertEqual(len(book.unique(dim=0)),6)
            signatures = set()
            for a,b in combinations(book,2):
                # Up to lane permutations and exchanging people.
                signature = tuple(sorted((int(a.sum()),int(b.sum()))))+(int((a!=b).sum()),)
                signatures.add(signature)
            self.assertEqual(len(signatures),n)

    @torch.inference_mode()
    def test_permutation_and_identical_codes(self):
        x = data(0,True)[0][:8]
        for name in ('shared','varied','unique'):
            net = Binding(name)
            z = net(x)
            book = codes(name)
            permuted = table(book[:,torch.randperm(8)])
            torch.testing.assert_close(z,net(x,alphabet=permuted))
            book[1] = book[0]
            tied = net(x,alphabet=table(book))
            torch.testing.assert_close(tied[::2],tied[1::2])
            self.assertTrue(torch.equal(net(x,per_bit=True).mean(1),z))

    @torch.inference_mode()
    def test_query_has_to_travel(self):
        x = data(0,True)[0][2:4]
        for kind in MODELS:
            net = Binding(kind)
            for kw in [dict(blanks=4),dict(cut=True)]:
                # Compare identical SIMD positions so the last few bits of
                # a reduction cannot change just because of its row index.
                self.assertTrue(torch.equal(net(x[:1],**kw),net(x[1:],**kw)))
            z = net(x,blanks=5)
            self.assertGreater(float((z[0]-z[1]).abs().sum()),0.)

    def test_triples(self):
        x, y = triples(0)
        self.assertEqual(x.shape, (5184,11))
        for row,label in zip(x.tolist(),y.tolist()):
            self.assertEqual(dict(zip(row[:9:3],row[2:9:3]))[row[9]],label+6)


if __name__ == '__main__':
    unittest.main()
