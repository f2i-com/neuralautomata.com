"""Additional development regressions for typed, scoped decisions."""
import unittest,torch
from copy import deepcopy
from stance.writer import Writer117,reviewed117,resolve
from stance.train import predict,load
from lnca.tokens import FIELDS

class WithdrawalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.w=Writer117()
        cls.reg={'Alice':'P0','Otis':'P1','Dana':'P2','Jin':'P3'}
    def decode(self,turns,events,year=2018,source='S0'):
        original=deepcopy(events)
        report=reviewed117(self.w.decode(turns,self.reg,source,year,events),self.reg)
        self.assertEqual(events,original)
        return report
    def saved(self,p='P0',field='city',v='Perth',seq=1,year=2012):
        return dict(seq=seq,action=['WRITE','S0',p,field,v],year=year)
    def test_all_fields_and_raw_spans(self):
        for f in FIELDS:
            i,j,a,b={'job':('artist','pilot','artist','pilot'),'city':('Perth','Sydney','Perth','Sydney'),
                     'colour':('red','blue','red','blue')}.get(f,('P1','P2','Otis','Dana'))
            opening=f'A friend suggested changing {a} to {b}.'
            for reply,status in [('I withdraw my objection.','ASK'),('I withdraw my request.',None),
                                 ('I withdraw my objection. Go ahead with the change.','REVIEW')]:
                with self.subTest(f=f,status=status):
                    d=self.decode([opening,reply],[self.saved(field=f,v=i)])
                    self.assertEqual([c['status'] for c in d['claims']],[status] if status else [])
                    if not status:continue
                    if status=='ASK':
                        with self.assertRaises(ValueError):resolve(d)
                        for answer in ['no','unsure']:self.assertIsNone(resolve(d,[answer])[0]['action'])
                    v=resolve(d,['yes'] if status=='ASK' else [None])[0]
                    self.assertEqual(v['action'][2:],['P0',f,j])
                    self.assertEqual(v['text'][slice(*v['spans']['value'])],b)
    def test_no_other_address(self):
        e=self.saved();t=['A friend suggested changing Perth to Sydney.','I withdraw my objection. Go ahead.']
        for ev,y,s in [([e],2018,'S1'),([e],2010,'S0'),([e,self.saved('P1',seq=2)],2018,'S0'),
                        ([e,self.saved(seq=2,year=2020)],2018,'S0')]:
            self.assertFalse(self.decode(t,ev,y,s)['claims'])
        self.assertFalse(self.decode([t[0],'I withdraw my objection. Use the new job title.'],[e])['claims'])
        self.assertFalse(self.decode(['Replace Sydney with Perth.',t[1]],[e])['claims'])
    def test_repeated_topic(self):
        a='A friend suggested changing Perth to Sydney.'
        b='I object to changing Perth to Sydney.'
        self.assertFalse(self.decode([a,b],[self.saved()])['claims'])
        d=self.decode([a,b,'I withdraw my objection.'],[self.saved()])
        self.assertEqual(d['claims'][0]['turn'],1)
        self.assertEqual(d['claims'][0]['status'],'ASK')
    def test_counterfactual_seeds(self):
        for seed in [11,23,47]:
            preds=predict(load(seed),['I withdraw my objection.','I withdraw my request.'])
            self.assertEqual([p['object'] for p in preds],['objection','request'])
