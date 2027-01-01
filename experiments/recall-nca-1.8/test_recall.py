"""Small deterministic controls. Run from the project root with Python and NumPy."""
import unittest,tempfile
from pathlib import Path
import numpy as np
from dialogue import Reader,Session,prior

class Linked(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.net=Reader()
    def setUp(self):self.g=Session(self.net)
    def check_claims(self,text,claims):
        lines=self.g.feed(text)
        actual=[(l['person'],l['relation'],l['value']) for l in lines if not l['error'] and l['act']=='report']
        self.assertEqual(actual,claims,text)
        return lines
    def test_city(self):
        text='Nadiya: Baran lives in Hobart, where he works as a baker.'
        rows=self.check_claims(text,[('Baran','lives','Hobart'),('Baran','works','baker')])
        self.assertTrue(all(row['original']==text and row['source']=='Nadiya' for row in rows))
        self.assertEqual(self.g.ask('What does Baran do for work?')[0],'baker')
        self.assertEqual(self.g.ask('Where does Baran live?')[0],'Hobart')

    def test_passive_and_pronoun(self):
        for seed in range(1,6):
            self.g=Session(Reader(seed))
            self.check_claims('Tilda: Eoin is followed by Cécile, with Akio following her.',
                              [('Cécile','follows','Eoin'),('Akio','follows','Cécile')])
            for q,a in [('Who follows Eoin?','Cécile'),('Who does Akio follow?','Cécile'),
                        ('Who follows Cécile?','Akio'),('Who does Eoin follow?','Unknown')]:
                self.assertEqual(self.g.ask(q)[0],a)
    def test_nested(self):
        self.check_claims('Jin: Amara, who lives in Perth, helps Niko, who trusts Lúcia.',
                           [('Amara','lives','Perth'),('Amara','helps','Niko'),('Niko','trusts','Lúcia')])
        self.assertEqual(self.g.ask('Who trusts Lúcia?')[0],'Niko')
        self.assertEqual(self.g.ask('Who does Amara trust?')[0],'Unknown')
    def test_previous_direction(self):
        self.check_claims('Ken: Davi is the one Maël follows.',[('Maël','follows','Davi')])
        self.assertEqual(self.g.ask('Who does Davi follow?')[0],'Unknown')
    def test_binary_contrast(self):
        self.check_claims('Ken: Nora lives in Perth, not Sydney, and helps Vera.',
                           [('Nora','lives','Perth'),('Nora','helps','Vera')])
    def test_distractors(self):
        self.check_claims('Ken: Robin lives in Perth and Reza wears a blue scarf.',[('Robin','lives','Perth')])
        self.check_claims('Kai: Luca works as a nurse, but only visits Perth.',[('Luca','works','nurse')])
        self.assertEqual(self.g.ask('Where does Luca live?')[0],'Unknown')
        self.assertEqual(self.g.ask('What colour does Reza like?')[0],'Unknown')
    def test_no_unconfirmed_updates(self):
        for s in ['Nisha might help Ravi and follow Oscar.','If Linh likes gold, she helps Lea.',
                  'I think Luca helps Dara and trusts Lia.', 'I met Zoë in Perth and helped her with a blue car.',
                  'Should Ida help Estelle and trust Ben?']:
            self.check_claims('Joy: '+s,[])
        self.assertFalse(self.g.bank.any())
    def test_shared_speaker_correction(self):
        self.g.feed('Mika: Rosa lives in Perth and helps Davi.\nJin: Rosa lives in Perth and helps Davi.\nMika: Actually, Rosa lives in Darwin and helps Vera.')
        self.assertEqual(self.g.ask('Where does Rosa live?')[0],'Conflict')
        self.g.tell('Jin: I retract my claim about where Rosa lives.')
        self.assertEqual(self.g.ask('Where does Rosa live?')[0],'Darwin')
        self.assertEqual(self.g.ask('Who does Rosa help?')[0],'Conflict')
    def test_ablated_state(self):
        g=self.g
        g.feed('Lea: Mamie trusts Davi, who helps Lúcia.')
        g.wait(6)
        branch=g.copy();branch.damage(range(16))
        self.assertEqual(branch.people,g.people)
        self.assertEqual(branch.ask('Who helps Lúcia?')[0],'Unknown')
        self.assertEqual(g.ask('Who helps Lúcia?')[0],'Davi')
    def test_save_in_flight(self):
        self.g.feed('Mara: Kamal likes green and trusts Kyle.')
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'state.npz';self.g.save(p)
            b=Session.load(p)
        np.testing.assert_equal(b.bank,self.g.bank)
        self.assertEqual(b.ask('Who does Kamal trust?')[0],'Kyle')
        self.assertEqual(b.ask('What colour does Kamal like?')[0],'green')
    def test_capacity(self):
        g=Session(self.net,capacity=2)
        rows=g.feed('Jin: Zoe trusts Lydia, who helps Max.')
        self.assertEqual(g.people,['Zoe','Lydia'])
        self.assertIn('slot',rows[-1]['error'])
        self.assertEqual(g.ask('Who does Zoe trust?')[0],'Lydia')
    def test_reciprocal(self):
        self.check_claims('Rue: Ali and Alba trust each other.',[('Ali','trusts','Alba'),('Alba','trusts','Ali')])
    def test_earlier_questions(self):
        self.g.feed('Jin: Who helps Luka?\nMay: Zara.\nJin: What about Mel?\nMay: Inès.')
        self.assertEqual(self.g.ask('Who helps Mel?')[0],'Inès')
        self.assertEqual(self.g.ask('Who helps Luka?')[0],'Zara')

if __name__=='__main__':unittest.main()
