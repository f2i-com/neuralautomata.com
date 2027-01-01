"""User-supplied checks and practical scope limits."""
import unittest,torch
from chat import Session,DEMO
from flex import Expanded

class Checks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.session=Session()

    def setUp(self):self.session.reset()

    def test_reader(self):
        s=self.session
        answers=[]
        for line in DEMO:
            s.send(line)
            if s.last_trace:
                v=s.last_trace[-1]['value']
                answers.append([s.display[x] for x in v] if isinstance(v,list) else s.display.get(v,v))
        self.assertEqual(answers,['Perth','Dana','Dana',['Lance'],['Lance','Orla'],'Darwin','Darwin','Hobart','green','Conflict','Hobart'])

    def test_inverse_sources(self):
        s=self.session
        for line in ['Mia: Lance trusts Alice.','Jin: Orla trusts Alice.','Who trusts Alice?']:s.send(line)
        self.assertEqual(len(s.last_trace[0]['evidence']),2)
        self.assertEqual(s.send('Where does she live?'),['Please name the person.'])
        s.send('Jin: I retract that Orla trusts Alice.')
        s.send('Who trusts Alice?')
        self.assertEqual(s.last_trace[0]['value'],[s.registry['Lance']])

    def test_ambiguity(self):
        s=self.session
        for q in ['Who trusts Alice and Orla?','Where does she live?']:
            s.send(q)
            self.assertFalse(s.last_trace)
        self.assertEqual(s.grid.nbytes,0)
        self.assertRaises(ValueError,s.send,'Ghost: Alice lives in Perth.')

    def test_bounds(self):
        r=self.session
        r.send('Where does '+'the person '*6+'Lance '+'trusts '*6+'live?')
        self.assertFalse(r.last_trace)
        self.assertRaises(ValueError,r.send,'Who '*82+'Alice?')

    def test_context_reset(self):
        s=self.session
        s.send('Mia: Vera lives in Perth.')
        s.reset()
        self.assertEqual(s.send('Where does she live?'),['Please name the person.'])
        s.send('Where does Vera live?')
        self.assertEqual(s.last_trace[0]['value'],'Unknown')
