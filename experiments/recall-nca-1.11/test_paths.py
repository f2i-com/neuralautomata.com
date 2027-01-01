"""Regression tests for questions and controlled changes to the graph and grid."""
import unittest
from unittest.mock import patch
from dialogue import Session,Reader,prior
from questions import decompose

TEXT="Mia: Lance trusts Alice.\nMia: Alice trusts Vera.\nJin: Orla trusts whoever Alice trusts."
Q="Who does the person Lance trusts trust?"

class Questions(unittest.TestCase):
    def setUp(self):
        self.g=Session()
        self.g.feed(TEXT)

    def test_concrete_failure_and_substitution(self):
        for seed in range(1,6):
            for value in ('Vera','Otis'):
                old=prior.Session(Reader(seed))
                g=Session(Reader(seed))
                for grid in (old,g):grid.feed(TEXT.replace('Vera',value))
                self.assertEqual(old.ask(Q)[0],'Alice')
                for p in ('Alice','Orla'):
                    self.assertEqual(g.copy().ask('Who does '+p+' trust?')[0],value)
                t=g.ticks
                self.assertEqual(g.ask(Q)[0],value)
                self.assertEqual(g.ticks-t,14)
                self.assertEqual([(h['person'],h['action']) for h in g.last_hops],[('Lance','continue'),('Alice','answer')])

    def test_same_plan_different_graph(self):
        self.g.feed('Mia: Dana trusts Otis.\nMia: Lance trusts Dana.')
        self.assertEqual(self.g.ask(Q)[0],'Otis')
        self.assertEqual(self.g.last_hops[-1]['person'],'Dana')

    def test_three_to_six_mixed_steps(self):
        g=Session()
        g.feed('Mia: Lance trusts Alice.\nMia: Alice follows Vera.\nJin: Vera helps Orla.\nJin: Orla trusts Edda.\nUma: Edda follows Rafi.\nUma: Rafi helps Anouk.')
        for i,value in enumerate(['Vera','Orla','Edda','Rafi','Anouk'],2):
            fields=['trusts','follows','helps']*2
            q='Who does '+'the person '*(i-1)+'Lance '+' '.join(fields[:i-1])+' '+fields[i-1][:-1]+'?'
            self.assertEqual(decompose(q),dict(start='Lance',fields=fields[:i]))
            t=g.ticks
            self.assertEqual(g.ask(q)[0],value)
            self.assertEqual(g.ticks-t,7*i)

    def test_cycles_end_at_requested_depth(self):
        self.g.feed('Mia: Alice trusts Lance.')
        self.assertEqual(self.g.ask('Lance → trusts → trusts → trusts → trusts → trusts → trusts?')[0],'Lance')
        self.assertEqual(len(self.g.last_hops),6)

    def test_conflict_at_first_hop(self):
        self.g.feed('Ada: Lance trusts Otis.')
        self.assertEqual(self.g.ask(Q)[0],'Conflict')
        self.assertEqual(len(self.g.last_hops),1)
        self.assertEqual(self.g.last_hops[0]['decision'],'stop')

    def test_later_missing_or_disputed(self):
        self.assertEqual(self.g.ask('Lance -> trusts -> trusts -> helps -> trusts?')[0],'Unknown')
        self.assertEqual(len(self.g.last_hops),3)
        self.g.feed('Ada: Alice trusts Nadia.')
        self.assertEqual(self.g.ask('Lance -> trusts -> trusts -> helps?')[0],'Conflict')
        self.assertEqual(len(self.g.last_hops),2)

    def test_no_silent_truncation(self):
        for q in ['Lance -> lives -> trusts?', 'Lance'+' -> trusts'*7+'?',
                  'Who does the person Lance does not trust follow?',
                  'Who does the person Lance trusts and follows trust?']:
            with self.assertRaises(ValueError):self.g.ask(q)
            self.assertEqual(self.g.last_hops,[])

    def test_terminal_attribute(self):
        self.g.feed('Mia: Vera works as a pilot.\nMia: Alice likes gold.')
        self.assertEqual(self.g.ask('What does the person the person Lance trusts trusts work as?')[0],'pilot')
        self.assertEqual(self.g.ask('What colour does the person trusted by Lance like?')[0],'gold')

    def test_delayed_link_interoperates(self):
        self.g.feed('Nell: Alice and Tom live in the same city.\nJin: Tom lives in Perth.')
        self.assertEqual(self.g.ask('Where does the person Lance trusts live?')[0],'Perth')

    def test_readout_vs_input(self):
        g=self.g
        g.feed('Mia: Dana trusts Otis.')
        g.wait(6)
        g.edit('Lance','trusts','Mia','Dana',[0])
        self.assertEqual(g.copy().ask_path(decompose(Q),access='input')[0],'Otis')
        self.assertEqual(g.copy().ask(Q)[0],'Vera')
        g.edit('Lance','trusts','Mia','Dana',range(16))
        self.assertEqual(g.copy().ask(Q)[0],'Otis')

    def test_evidence_guard(self):
        g=self.g
        g.wait(6)
        g.damage([8])
        self.assertEqual(g.ask(Q)[0],'Unknown')
        self.assertEqual(len(g.last_hops),1)
        self.assertEqual(g.last_hops[0]['raw'],'Alice')
        self.assertGreater(g.last_hops[0]['score'],.95)
        self.assertEqual(g.last_hops[0]['action'],'stop')

    def test_controller_can_veto_but_cannot_overrun(self):
        for proposed in ('stop','answer','continue'):
            with patch('dialogue.policy',return_value=(proposed,.99)):
                self.assertEqual(self.g.ask(Q)[0],'Unknown')
                self.assertEqual(len(self.g.last_hops),2 if proposed=='continue' else 1)
        self.assertEqual(self.g.ask(Q)[0],'Vera')

    def test_copy_mode_and_no_pending_question(self):
        g=self.g
        t=g.ticks
        self.assertEqual(g.ask(Q,'copy')[0],'Vera')
        self.assertEqual(g.ticks-t,14)
        self.assertIsNone(g.pending)
        self.assertEqual(len(g.last_hops),2)
        self.assertEqual(g.ask('Who does Lance trust?')[0],'Alice')
        self.assertEqual(g.last_hops,[])

if __name__=='__main__':unittest.main()
