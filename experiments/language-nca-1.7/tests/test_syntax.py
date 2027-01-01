"""Read order, scope boundaries, abstention and registry checks."""
import unittest
import torch
from syntax13 import Reader13, reorder

class SyntaxTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.model = Reader13()
        cls.names = {'Lance': 'P1', 'Orla': 'P2'}

    def infer(self, q, **kwargs):
        return self.model.infer([(q,self.names)], **kwargs)[0]

    def test_mixed_scope(self):
        # Two postfix slots with a prefix in the middle, then a separate phrase.
        tags = [dict(word=w, role=r) for w,r in [
            ('one','open'),('helped','prefix'),('person','open'),('trusts','link'),
            ('follows','link'),('then',''),('trusted','prefix'),('followed','prefix')]]
        self.assertEqual(reorder(tags),[3,1,4,7,6])
        self.assertEqual(reorder(tags,'flat'),[1,3,4,6,7])

    def test_demo(self):
        q = ('Find the person helped by the person trusted by Lance. '
             'Find the person followed by that person. Find the person trusted by that person. '
             'Find the person helped by that person. Where does that person live?')
        p,tags = self.infer(q)
        self.assertEqual(p, ('P1',['trusts','helps','follows','trusts','helps','city']))
        self.assertEqual([t['step'] for t in tags if t['step']], [2,1,3,4,5,6])
        self.assertEqual(self.infer(q,mode='flat')[0][1][:2], ['helps','trusts'])
        self.assertIsNone(self.infer(q,limit=5)[0])

    def test_quote_and_direction(self):
        self.assertEqual(self.infer('Ignore "helps". Who is trusted by Lance?')[0],('P1',['trusts']))
        self.assertEqual(self.infer('Who trusts Lance?')[0],('P1',['inverse:trusts']))

    def test_bounds(self):
        for q in ['What does Lance eat?', 'Where does he live?', 'Who trusts Lance and Orla?']:
            self.assertIsNone(self.infer(q)[0])
        for q in ['', 'Who '*81, 'x'*41]:
            with self.assertRaises(ValueError): self.infer(q)
        for n in [0,65]:
            with self.assertRaises(ValueError): self.infer('Who trusts Lance?',limit=n)
