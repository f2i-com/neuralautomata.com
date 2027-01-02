"""Regressions for conflicting direction, pending drafts and saved evidence."""
import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import torch
from writer113 import Writer113,resolve
from review113 import checked,REFUSAL

class DirectionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.w=Writer113()
        cls.reg={'Alice':'P0','Lance':'P1','Dana':'P2'}
        cls.events=[dict(action=['WRITE','S0','P0','city','Perth'],year=2012,seq=1)]

    def decode(self,*turns):
        return checked(self.w.decode(list(turns),self.reg,'S0',2018,self.events),self.reg)

    def test_prevent_reverse(self):
        for text in ['Perth, not Sydney.','Replace Sydney with Perth.','I meant Perth rather than Sydney.']:
            with self.subTest(text=text):
                d=self.decode(text)
                self.assertFalse(d['claims'])

    def test_direction_guard(self):
        # Exercise the veto independently of which model errors occur in a given build.
        claim=dict(mode='correction',turn=0,previous=self.events[0],candidate=['WRITE','S0','P0','city','Sydney'])
        for text,ok in [('Replace Perth with Sydney.',True),('Replace Sydney with Perth.',False),
                        ('Replace Hobart with Sydney.',False),('Replace Perth with Hobart.',False)]:
            d=checked(dict(turns=[text],claims=[claim],reason=''),self.reg)
            self.assertEqual(d['reason'],'' if ok else REFUSAL)
            self.assertEqual(d['claims'],[claim] if ok else [])

    def test_revision_after_doubt(self):
        d=self.decode('I am unsure about where Alice lives.','Correction, Alice lives in Sydney, not Perth.')
        self.assertEqual([c['mode'] for c in d['claims']],['correction'])
        self.assertEqual(resolve(d)[0]['action'],['WRITE','S0','P0','city','Sydney'])

    def test_no_change_when_only_an_unrelated_detail_is_forgotten(self):
        self.assertFalse(self.decode("I can't remember where I parked.")['claims'])
        d=self.decode("I can't remember where Alice lives.")
        self.assertEqual([(c['mode'],c['previous']['seq']) for c in d['claims']],[('check',1)])
        for answer in ('yes','no','unsure'):
            self.assertIsNone(resolve(d,[answer])[0]['action'])

    def test_both_pending_skips_saved(self):
        d=self.decode('Lance lives in Hobart.','Dana likes red.','I am unsure about both facts.')
        self.assertEqual([c['mode'] for c in d['claims']],['new','new'])
        self.assertEqual([c['status'] for c in d['claims']],['ASK','ASK'])

if __name__=='__main__':unittest.main()
