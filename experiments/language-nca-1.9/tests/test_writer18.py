"""Contracts of the write gate. All examples are diagnostics."""
import unittest
import torch
from writer18 import Writer18

class WriteGate(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.writer=Writer18()
        cls.names={'Maël':'P8','Davi':'P1','Orla':'P7'}

    def read(self,text):
        return self.writer.decode(text,self.names,'S2',2018)

    def test_passive_pair(self):
        for a,b in [('Maël','Davi'),('Davi','Maël')]:
            for q in [f'{a} trusts {b}.',f'{b} is trusted by {a}.']:
                d=self.read(q)
                self.assertEqual(d['action'],['WRITE','S2',self.names[a],'trusts',self.names[b]])
                self.assertEqual(q[slice(*d['spans']['person'])],a)
                self.assertEqual(q[slice(*d['spans']['value'])],b)

    def test_uncertainty(self):
        for q in ['Maybe Orla lives in Perth.','I heard Maël helps Davi.',
                  'Orla does not trust Davi.','If Orla lives in Perth, stay.',
                  'Does Orla live in Perth?', 'I retract that Orla might live in Perth.']:
            d=self.read(q)
            self.assertFalse(d['approved'])
            self.assertIsNone(d['action'])
            self.assertTrue(d['veto'])

    def test_typed_arguments(self):
        for q in ['Davi trusts Davi.', 'Maël and Orla both trust Davi.',
                  'Unregistered lives in Perth.', 'Orla lives in blue.', 'Orla trusts Perth.',
                  'She likes green.', 'Orla lives in P2.']:
            self.assertIsNone(self.read(q)['action'],q)

    def test_retraction(self):
        q='I retract that Davi is trusted by Maël.'
        d=self.read(q)
        self.assertEqual(d['action'],['RETRACT','S2','P8','trusts','Unknown'])
        self.assertEqual(q[slice(*d['spans']['person'])],'Maël')
        self.assertIsNone(d['spans']['value'])

    def test_identity_blind(self):
        a=self.read('Maël follows Davi.')
        b=self.read('Orla follows Maël.')
        self.assertEqual(a['scores'],b['scores'])
        self.assertNotEqual(a['action'],b['action'])

    def test_bounds(self):
        for q in ['','word '*82,'x'*41]:
            self.assertRaises(ValueError,self.read,q)
        self.assertRaises(ValueError,self.writer.decode,'Orla lives in Perth.',self.names,'S0',0)
        self.assertRaises(ValueError,self.writer.decode,'Orla lives in Perth.',self.names,'S4',2019)
