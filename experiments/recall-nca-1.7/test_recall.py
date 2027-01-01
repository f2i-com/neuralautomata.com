import unittest,tempfile
from pathlib import Path
import numpy as np
from dialogue import Session,prior
from roles import examples

class RecallTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.net=prior.Reader()
    def setUp(self):self.g=Session(self.net)

    def test_directions(self):
        self.assertFalse(any(t=='A is the one B follows' for t,_,_ in examples()))
        for seed in range(1,6):
            g=Session(prior.Reader(seed))
            m=g.tell('Ken: Davi is the one Maël follows.')
            self.assertEqual((m['source'],m['person'],m['relation'],m['value']),('Ken','Maël','follows','Davi'))
            for q,a in [('Who does Maël follow?','Davi'),('Who follows Davi?','Maël'),('Who does Davi follow?','Unknown')]:
                self.assertEqual(g.ask(q)[0],a)

    def test_multiple_matches_and_disputes(self):
        g=self.g
        g.feed('Jo: Wren helps Paz and Amélie helps Paz.\nXin: Wren helps Paz.')
        self.assertEqual(g.ask('Who helps Paz?')[0],'Wren, Amélie')
        g.tell('Jo: Wren helps Xin.')
        self.assertEqual(g.ask('Who helps Paz?')[0],'Amélie')
        self.assertEqual(g.ask('Who does Wren help?')[0],'Conflict')
        self.assertEqual(g.ask('Who helps Oleg?')[0],'Unknown')
        self.assertNotIn('Oleg',g.people)

    def test_no_transcript_read(self):
        g=self.g
        g.tell('Ivo: Davi is the one Maël follows.')
        g.wait(6)
        self.assertEqual(g.ask('Who follows Davi?')[0],'Maël')
        g.damage(range(16))
        self.assertEqual(g.ask('Who follows Davi?')[0],'Unknown')
        self.assertEqual(g.ask('Who does Maël follow?')[0],'Unknown')

    def test_chat(self):
        g=self.g
        lines=g.feed('Maya: Hi! Inez lives in Perth and works as a nurse.\nLiu: Who does Inez help?\nMaya: Inès.')
        self.assertEqual([x['act'] for x in lines],['aside','report','report','ask','report'])
        self.assertEqual(g.ask('Where does Inez live?')[0],'Perth')
        self.assertEqual(g.ask("What is Inez's job?")[0],'nurse')
        self.assertEqual(g.ask('Who helps Inès?')[0],'Inez')

    def test_question_context(self):
        g=self.g
        g.feed('Ed: Where does Rosa live?\nRani: Perth.\nEd: What about Jule?')
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'session.npz';g.save(f)
            recovered=Session.load(f)
        recovered.tell('Pavel: Sydney.')
        self.assertEqual(recovered.ask('Where does Jule live?')[0],'Sydney')
        self.assertEqual(recovered.ask('What about Rosa?')[0],'Perth')
        self.assertEqual(g.ask('Where does Jule live?')[0],'Unknown')

    def test_unsafe_writes(self):
        g=self.g
        g.tell('Zoe: Maël follows Davi.')
        g.wait(6)
        frozen=g.bank.copy()
        for turn in ['Davi moved to Rome.', 'Maël thought about living in Perth.', 'Maël might trust Ken.',
            'Davi is friends with Lia.', 'Maël does not follow Ken.', 'No way Davi follows Maël!',
            'If Maël trusts Davi, I trust Ken.', 'Maël follows Davi’s advice.', 'Maël wants to help Lia.',
            'Lia likes coffee.', 'Lia wrote that Davi follows Ken.', 'I heard that Maël follows Lia.',
            'He helps her.', 'Davi plays chess with Nino.', 'Yesterday, Maël helped Lia.']:
            line=g.tell('Zoe: '+turn)
            self.assertTrue(line['error'] or line['act']=='aside',line)
            np.testing.assert_array_equal(g.bank,frozen)
        self.assertEqual(g.people,['Maël','Davi'])

    def test_quote(self):
        g=self.g
        g.tell('Ava: Davi is the one Maël follows.')
        g.tell('Ava: Actually, Maël follows Sol.')
        self.assertTrue(g.tell('Ava: I take back my claim that Davi is the one Maël follows.')['error'])
        self.assertEqual(g.ask('Who does Maël follow?')[0],'Sol')
        g.tell('Ava: I withdraw my claim that Sol is the one Maël follows.')
        self.assertEqual(g.ask('Who does Maël follow?')[0],'Unknown')

    def test_inflight(self):
        g=self.g
        g.tell('Alba: Maël follows Dev.')
        g.tell('Lise: Maël follows Iñes.')
        g.reuse_speaker('Alba','Mo')
        self.assertEqual(g.ask('Who does Maël follow?')[0],'Iñes')
        self.assertFalse(g.bank[:,:,:,0].any())

    def test_split_disjunction(self):
        g=self.g
        g.feed('Luz: Davi helps Val or Inez.\nLuz: Maybe Davi follows Lee and trusts Pam.')
        self.assertFalse(g.bank.any())

    def test_empty(self):
        self.assertEqual(self.g.ask('Who follows Sunil?')[0],'Unknown')
        self.assertEqual(self.g.people,[])
        self.assertEqual(self.g.sources,[])

if __name__=='__main__':unittest.main()
