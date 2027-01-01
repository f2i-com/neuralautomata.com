"""Exercise the numeric feature, context offsets and live memory session."""
import unittest
from unittest.mock import patch
import torch
from syntax13 import Lexicon
from reader15 import Reader15
from reader16 import Reader16
from chat import Session
import gate16
from wording16 import gate_stream

class TemporalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.lex=Lexicon()
        cls.reader=Reader16(features=cls.lex)
        cls.names={'Lance':'P7'}

    def test_parent_equivalence(self):
        items=[(q,self.names) for q in ('Where does Lance live?', 'Who followed Lance in 1973?')]
        x=self.lex.matrix(self.lex.extract(items))[:,:,:448]
        torch.testing.assert_close(gate16.load('pair-11')(x), Reader15(features=self.lex).support(x))

    @torch.no_grad()
    def test_distant_offsets(self):
        model=gate16.Gate()
        for w in model.parameters():w.zero_()
        model.word.weight[0,0]=1
        model.extra.weight[0,::48]=torch.tensor([1.,2.,3.,4.])
        model.output.weight[0,48]=1
        for pos,gain in enumerate([0.,0.,1.,3.]):
            for sign in [1,-1]:
                x=torch.zeros(1,7,448)
                x[0,3,1]=1
                x[0,3-sign*pos,0]=1
                self.assertEqual(model(x).item(),gain+int(sign<0 and pos>1))

    def test_training_runtime_agreement(self):
        blocks=list(gate_stream(11,384))
        rows=[r for group,_ in blocks for r in group]
        with patch.object(gate16,"Lexicon",return_value=self.lex):
            bank,masked,ids,y,matched=gate16.prepare(11,384,'cpu')
        records=self.lex.extract([(q,reg) for q,reg,_ in rows])
        x=self.lex.matrix(records)
        self.assertTrue(torch.equal(bank[ids],x[:,:,:448]))
        self.assertTrue(torch.equal(masked[ids],self.reader.gate_input(x,records)))
        self.assertFalse(torch.equal(bank,masked))
        self.assertTrue(torch.equal(bank[ids],x[:,:,:448]))
        self.assertEqual(y.tolist(),[ok for _,_,ok in rows])
        self.assertEqual(matched.tolist(),[flag for _,flag in blocks])
        for group,matched in blocks:
            if matched:self.assertEqual([ok for _,_,ok in group],[1,1,0,0])

    def test_registered_numeric_slot_is_preserved(self):
        records=self.lex.extract([('Where does 2012 live?',{'2012':'P4'}),('Did Lance live here in 2012?',self.names)])
        x=self.lex.matrix(records)
        signals=self.reader.gate_input(x,records)
        self.assertTrue(torch.equal(signals[0,2],x[0,2,:448]))
        self.assertTrue(torch.equal(signals[1,5],torch.from_numpy(gate16.NUMBER)))

    def test_support_invariance(self):
        for fmt,decline in [('Where does Lance live as of {}?',True),
                            ('Question number {}. Where does Lance live?',False)]:
            rows=list(self.reader.details([(fmt.format(y),self.names) for y in ('1979','2012','2025','0007')]))
            for r in rows:
                self.assertAlmostEqual(rows[0]['support'],r['support'],places=6)
                self.assertEqual(r['rejected'],decline)
                self.assertEqual(r['plan'],None if decline else ('P7',['city']))

    def test_historical_query_skips_current_after_correction(self):
        session=Session()
        for city in ('Perth','Hobart'):
            session.send('Mia: Lance lives in '+city+'.')
            with patch.object(session.grid,'trace') as trace:
                result=session.send('As of 2012, where does Lance live?')
                self.assertIn('2012',result[0])
                trace.assert_not_called()
            self.assertEqual(session.last_trace[-1]['value'],'Unknown')
            session.send('Question number 2012. Where does Lance live?')
            self.assertEqual(session.last_trace[-1]['value'],city)

    def test_accepted_request_and_missing_value(self):
        session=Session()
        session.send('Where does Lance live as of today?')
        self.assertEqual(session.last_trace[-1]['value'],'Unknown')
