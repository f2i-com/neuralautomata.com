"""Secondary controller regressions, independent of the second panel."""
import unittest,torch
from refinement.editor import Editor116,reviewed116
from writer113 import resolve

class ReplyDirection(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.model=Editor116()
        cls.reg={'Alice':'P0','Jin':'P1'}
        cls.events=[dict(seq=1,action=['WRITE','S0','P0','city','Perth'],year=2012)]
    def get(self,*turns):
        return reviewed116(self.model.decode(turns,self.reg,'S0',2018,self.events),self.reg)
    def test_already_saved_destination(self):
        for first in ['Replace Sydney with Perth.', 'A friend suggested changing Sydney to Perth.',
                      'Jin suggested using Perth instead of Sydney.']:
            with self.subTest(first=first):
                self.assertFalse(self.get(first,'Please do that.')['claims'])
    def test_adoption_versus_unrelated_speech(self):
        first='A friend suggested changing Perth to Sydney.'
        for last in ['I want to go home.', 'Yes.', 'My friend says go ahead.', 'I have not decided yet.',
                     'Wait, keep Perth.', 'I agree, but do not make the change.']:
            with self.subTest(last=last):
                self.assertFalse(self.get(first,last)['claims'])
        d=self.get(first,'I agree. Go ahead with that change.')
        self.assertEqual(len(d['claims']),1)
        self.assertEqual(d['claims'][0]['status'],'REVIEW')
        self.assertEqual(d['claims'][0]['previous']['seq'],1)
        row=resolve(d)[0]
        self.assertEqual(row['action'],['WRITE','S0','P0','city','Sydney'])
        self.assertEqual(row['text'][slice(*row['spans']['value'])],'Sydney')
    def test_cancellation_recommitment(self):
        t=['Replace Perth with Sydney.', 'Actually, leave it as it was.']
        self.assertEqual(self.get(*t)['claims'],[])
        self.assertEqual(self.get(*t,'On second thought, go ahead.')['claims'][0]['candidate'][4],'Sydney')
        self.assertEqual(self.get(*t,'On second thought, go ahead.',"Wait, don't change Alice's city.")['claims'],[])
