"""Regression examples for the two-value branch, distinct from the independent study."""
import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import torch
from writer114 import Writer114,resolve
from review114 import checked114,REJECT,MISSING

class DirectionStudy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.w=Writer114()
        cls.reg={'Alice':'P0','Dana':'P1','Lance':'P2'}

    def test_same_request_different_ledger(self):
        for wording in ['Sydney, not Perth.','Replace Perth with Sydney.']:
            outputs=[]
            for old in ['Perth','Sydney']:
                events=[dict(seq=1,year=2012,action=['WRITE','S0','P0','city',old])]
                d=checked114(self.w.decode([wording],self.reg,'S0',2018,events),self.reg)
                info=d['routes'][0]['direction']
                self.assertEqual([info['from'],info['to']],['Perth','Sydney'])
                self.assertEqual([c['candidate'][4] for c in d['claims']],['Sydney'] if old=='Perth' else [])
                outputs.append(info['score'])
            self.assertEqual(*outputs)

    def test_no_registered_value_or_type_shortcut(self):
        trials=[]
        for f,old,new in [('city','Perth','Sydney'),('job','teacher','artist'),
                          ('colour','red','blue'),('trusts','P1','P2')]:
            rev={v:k for k,v in self.reg.items()}
            text=f'{rev.get(new,new)}, not {rev.get(old,old)}.'
            trials.append(([text],self.reg,'S0',2018,[dict(seq=1,year=2012,action=['WRITE','S0','P0',f,old])]))
        ds=self.w.details(trials)
        scores=[d['routes'][0]['direction']['score'] for d in ds]
        self.assertLess(max(scores)-min(scores),1e-7)
        self.assertEqual([d['claims'][0]['candidate'][4] for d in ds],['Sydney','artist','blue','P2'])

    def test_quote_and_question_are_read_only(self):
        for text in ['Replace "Perth" with "Sydney".','Did I say Perth? I meant Sydney.']:
            d=self.w.decode([text],self.reg,'S0',2018,[dict(seq=1,year=2012,action=['WRITE','S0','P0','city','Perth'])])
            self.assertEqual(d['claims'],[])

    def test_backdated_and_other_source_edits(self):
        event=dict(seq=1,year=2012,action=['WRITE','S0','P0','city','Perth'])
        for src,date in [('S0',2011),('S1',2018)]:
            d=self.w.decode(['Sydney, not Perth.'],self.reg,src,date,[event])
            self.assertEqual(resolve(d),[])

    def test_post_study_veto(self):
        event=dict(seq=1,year=2012,action=['WRITE','S0','P0','city','Perth'])
        d=self.w.decode(['Drop Sydney in favour of Perth.'],self.reg,'S0',2018,[event])
        self.assertEqual(d['claims'][0]['candidate'][4],'Sydney')
        safe=checked114(d,self.reg)
        self.assertEqual(safe['reason'],REJECT)
        self.assertFalse(safe['claims'])
        missing=dict(turns=["I'm less certain Alice lives in Sydney."],claims=[dict(mode='new',turn=0)])
        self.assertEqual(checked114(missing,self.reg)['reason'],MISSING)

if __name__=='__main__':unittest.main()
