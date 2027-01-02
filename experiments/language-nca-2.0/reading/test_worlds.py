from unittest import TestCase
from .worlds import world
from .prepare import inspect,Archive

class Worlds(TestCase):
    def test_reproducible(self):
        self.assertEqual(world('train',10),world('train',10))
    def test_annotated_pairs(self):
        for i in range(60):
            w=world('train',i)
            inspect(w)
            a,b=w['passages']
            self.assertEqual(a['pair'],b['pair'])
            self.assertTrue(any(u['value']!=v['value'] or u['action']!=v['action']
                for u,v in zip(a['turns'],b['turns'],strict=True)))
    def test_duplicate_rejected(self):
        w=world('train',2)
        seen=Archive(.85)
        self.assertIsNone(seen.check(w,'train'))
        self.assertEqual(seen.check(w,'dev'),'exact')
