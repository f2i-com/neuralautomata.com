"""Turn-order and reference checks on the default model, using synthetic messages."""
import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import torch
from dialogue112 import REG
from routing.model import Conversation
from writer112 import resolve

class AutomaticTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.model=Conversation()

    def check_turns(self,turns,statuses):
        d=self.model.decode(turns,REG,'S1',2018)
        self.assertEqual([c['status'] for c in d['claims']],statuses)
        return d

    def test_earlier_followup_cannot_change_future_fact(self):
        d=self.check_turns(['Ada lives in Perth.','I am unsure about the city.','Ada likes red.'],['ASK','REVIEW'])
        self.assertEqual([c['later'] for c in d['claims']],[1,-1])
        self.assertEqual([r['kind'] for r in d['routes']],['FACT','FOLLOWUP','FACT'])
        self.assertIsNone(resolve(d,['no',None])[0]['action'])

    def test_two_later_messages(self):
        d=self.check_turns(['Ada lives in Perth.','Ada likes red.','I am unsure about the city.',
                            'I am unsure about the colour.'],['ASK','ASK'])
        self.assertRaises(ValueError,resolve,d,['yes'])
        self.assertEqual([x['approved'] for x in resolve(d,['no','yes'])],[False,True])
        self.check_turns(['Ada lives in Perth.','Ada likes red.','I am unsure about the colour.',
                          'I am certain about the city.'],['REVIEW','ASK'])

    def test_same_subject_and_underspecified_subject(self):
        facts=['Ada lives in Perth.','Ada likes red.']
        self.check_turns(facts+['I am unsure about Ada’s colour.'],['REVIEW','ASK'])
        self.check_turns(facts+['I am unsure about Ada’s city.'],['ASK','REVIEW'])
        self.check_turns(facts+['I am unsure about Ada.'],['ASK','ASK'])

    def test_reciprocal_roles(self):
        facts=['Ada helps Bea.','Bea helps Ada.']
        self.check_turns(facts+['I am unsure about who Bea helps.'],['REVIEW','ASK'])
        self.check_turns(facts+['I am unsure about who helps Bea.'],['ASK','REVIEW'])

    def test_duplicate_claim_does_not_reach_review(self):
        d=self.check_turns(['Ada lives in Perth.','Ada lives in Hobart.'],[])
        self.assertTrue(d['reason'])
        self.assertEqual(resolve(d),[])

if __name__=='__main__':unittest.main()
