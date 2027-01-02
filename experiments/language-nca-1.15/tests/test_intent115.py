"""Regression tests for evidence isolation, protected inputs and review checks."""
import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import torch
from revision.writer import Writer115,resolve,checked115
from review115 import reviewed,RULES

class IntentTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.w=Writer115()
        cls.reg={'Alice':'P0','Dana':'P1','Lance':'P2','Jin':'P3'}
        cls.events=[dict(seq=1,action=['WRITE','S0','P0','city','Perth'],year=2012)]

    def get(self,text,events=None):
        return self.w.decode([text],self.reg,'S0',2018,self.events if events is None else events)

    def test_quotation_boundaries(self):
        for left,right in [('"','"'),('“','”'),('‘','’'),("'", "'")]:
            plain=f'Replace {left}Perth{right} with {left}Sydney{right}.'
            with self.subTest(plain=plain):
                a=reviewed(self.get(plain),self.reg)
                self.assertEqual(a['claims'][0]['candidate'][4],'Sydney')
                op=resolve(a)[0]
                self.assertEqual(op['text'][slice(*op['spans']['value'])],'Sydney')
                self.assertTrue(op['text'].startswith(plain))
                speech=f'Jin said, {left}Replace Perth with Sydney.{right}'
                self.assertFalse(self.get(speech)['claims'])

    def test_no_cross_source_backdated_or_ambiguous_edits(self):
        for text in ['Did I say Perth? Sorry, I meant Sydney.','Replace "Perth" with "Sydney".']:
            for name,date in [('S1',2018),('S0',2011)]:
                d=self.w.decode([text],self.reg,name,date,self.events)
                self.assertFalse(reviewed(d,self.reg)['claims'])
            two=self.events+[dict(seq=2,year=2012,action=['WRITE','S0','P1','city','Perth'])]
            self.assertFalse(reviewed(self.get(text,two),self.reg)['claims'])

    def test_negation_and_questions_are_read_only(self):
        for text in ['Did I say Perth or Sydney?', 'Should I replace "Perth" with "Sydney"?',
                     'Do not replace Perth with Sydney.', 'Did I say Perth? Did I mean Sydney?']:
            with self.subTest(text=text):
                self.assertFalse(reviewed(self.get(text),self.reg)['claims'])

    def test_same_direction_with_changed_ledger(self):
        a='Did I say Perth? Sorry, I meant Sydney.'
        b=[dict(seq=1,year=2012,action=['WRITE','S0','P0','city','Sydney'])]
        change=self.get(a)
        keep=self.get(a,b)
        self.assertEqual(keep['routes'][0]['direction']['decision'],'keep')
        self.assertEqual(change['routes'][0]['direction']['to'],keep['routes'][0]['direction']['to'])
        self.assertEqual(keep['claims'],[])

    def test_veto_never_rewrites_the_candidate(self):
        d=self.get('Sydney, not Perth.')
        for t,k in [('Swap in Perth for Sydney.','orderMessage'),('I heard someone asking to use Sydney, not Perth.','reportMessage')]:
            d['turns']=[t]
            self.assertTrue(checked115(d,self.reg)['claims'])
            safe=reviewed(d,self.reg)
            self.assertEqual(safe['claims'],[])
            self.assertEqual(safe['reason'],RULES[k])
            self.assertEqual(d['claims'][0]['candidate'][4],'Sydney')
if __name__=='__main__':unittest.main()
