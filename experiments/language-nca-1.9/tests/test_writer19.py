"""Check scope, matched evidence, approval and persistence at the 1.9 boundary."""
from pathlib import Path
import unittest,tempfile
from unittest.mock import Mock,patch
import torch
from writer19 import Writer19
from guard.chat import ReviewedSession
from guard.detail import Detail
from eval.controls19 import bag

class ScopeChecks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.w=Writer19()
        cls.reg={'Alice':'P2','Lance':'P7','Dana':'P8'}

    def test_swap_scope(self):
        a='I am unsure about the date, but I am sure that Alice lives in Sydney.'
        b='I am sure about the date, but I am unsure that Alice lives in Sydney.'
        self.assertEqual(bag(a),bag(b))
        positive=self.w.decode(a,self.reg)
        self.assertEqual(positive['kind'],'aside')
        self.assertEqual(positive['action'],['WRITE','S0','P2','city','Sydney'])
        self.assertIsNone(self.w.decode(b,self.reg)['action'])

    def test_weak_and_verified(self):
        for q in ['Alice lives in Sydney, as far as I know.',
                  'An anonymous tip suggests that Alice lives in Sydney.',
                  'Lance might lend Alice a helping hand.',
                  'Lance is of no help to Alice.']:
            self.assertIsNone(self.w.decode(q,self.reg)['action'],q)
        self.assertEqual(self.w.decode('The official record confirms that Alice lives in Sydney.',self.reg)['action'],
                         ['WRITE','S0','P2','city','Sydney'])

    def test_title_and_voice(self):
        for q,op in [('The teacher’s name is Alice.',['P2','job','teacher']),
                     ('Dana is trusted by Lance.',['P7','trusts','P8']),
                     ('Lance is trusted by Dana.',['P8','trusts','P7'])]:
            self.assertEqual(self.w.decode(q,self.reg,'S2',2018)['action'],['WRITE','S2',*op])

    def test_hold_before_confirmation(self):
        with tempfile.TemporaryDirectory() as folder:
            file=Path(folder)/'test.json'
            review=Mock(return_value=True)
            s=ReviewedSession(xdb=file,confirm=review)
            s.send('Mia: [2012] Alice lives in Perth.')
            original=file.read_bytes()
            review.reset_mock()
            with patch('chat.xdb18.apply') as store:
                s.send('Mia: [2018] I have a vague idea the runaway favourite among colours for Alice is red.')
                self.assertTrue(s.writer.evidence['required'])
                self.assertFalse(s.writer.evidence['allow'])
                self.assertIsNone(s.last_decision['action'])
                store.assert_not_called()
                review.assert_not_called()
            self.assertEqual(file.read_bytes(),original)
            review.return_value=False
            s.send('Mia: [2018] I forget the street, but Alice lives in Sydney.')
            self.assertIn('street',review.call_args.args[0])
            self.assertEqual(file.read_bytes(),original)
            review.return_value=True
            s.send('Mia: [2018] I forget the street, but Alice lives in Sydney.')
            t=ReviewedSession(xdb=file,confirm=review)
            self.assertEqual(t.timeline.at(2012).read('P2','city'),'Perth')
            self.assertEqual(t.grid.read('P2','city'),'Sydney')

    def test_no_confirmation_bypass(self):
        self.assertRaises(ValueError,ReviewedSession,confirm=None)

    def test_evidence_cannot_promote(self):
        d=self.w.decode('Maybe Alice lives in Sydney.',self.reg)
        proof,=Detail(self.w.features).check([d],[self.reg])
        self.assertFalse(proof['allow'])
        self.assertIsNone(proof['span'])
