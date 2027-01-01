"""Causal checks and regression tests on the shipped seed-one implementation."""
import unittest,tempfile
from pathlib import Path
import numpy as np
from dialogue import Reader,Session


class Checks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.net=Reader(1)

    def history(self,*lines):
        g=Session(self.net)
        for line in lines:
            result=g.tell(line)
            self.assertFalse(result['error'],(line,result))
        return g

    def test_interrupt(self):
        g=self.history('Suri: Léa lives in Sydney.','Mark: Luna likes blue.',
                       'Suri: Actually, make that Perth.')
        self.assertEqual(g.ask('Where does Léa live?')[0],'Perth')
        self.assertEqual(g.ask('What colour does Luna like?')[0],'blue')
        self.assertTrue(g.tell('Pablo: I take that back.')['error'])

    def test_pair(self):
        g=self.history('Lex: Darby likes red.','Lex: She lives in Perth.',
                       'Paola: Darby trusts Rune.','Paola: He helps her.')
        self.assertEqual(g.ask('Who does Rune help?')[0],'Darby')
        self.assertEqual(g.ask('Who does Darby help?')[0],'Unknown')
        g=self.history('Paola: Darby trusts Rune.')
        self.assertTrue(g.tell('Paola: He helps her.')['error'])

    def test_nonclaim(self):
        g=self.history('Mai: Jean-Luc likes gold.','Mai: Maybe Jean-Luc likes red.',
                       'Mai: If Jean-Luc likes blue.',"Mai: Jean-Luc doesn't like green.")
        self.assertEqual(g.ask('What colour does Jean-Luc like?')[0],'gold')

    def test_stale_quoted_claim(self):
        g=self.history('Ari: Dana likes gold.','Ari: Dana likes red.')
        self.assertTrue(g.tell('Ari: I retract my claim that Dana likes gold.')['error'])
        self.assertEqual(g.ask('What colour does Dana like?')[0],'red')
        self.assertEqual(g.tell('Ari: I retract my claim that Dana likes red.')['act'],'withdraw')
        self.assertEqual(g.ask('What colour does Dana like?')[0],'Unknown')

    def test_speakers(self):
        g=self.history('Ari: Dana trusts Noel.','Jin: Dana trusts Noel.','Uma: Dana trusts Luca.')
        self.assertEqual(g.ask('Who does Dana trust?')[0],'Conflict')
        self.assertEqual(g.tell('Uma: I take back my claim that Dana trusts Luca.')['act'],'withdraw')
        self.assertEqual(g.ask('Who does Dana trust?')[0],'Noel')

    def test_prefix_and_question(self):
        g=self.history('Ari: Dana likes red.')
        self.assertTrue(g.tell('Ari: Dana likes')['error'])
        g.wait(6)
        before=g.bank.copy()
        for _ in range(32):
            self.assertEqual(g.ask('What color does Dana like?')[0],'red')
        np.testing.assert_array_equal(g.bank,before)
        g.tell('Ari: Make that gold.')
        self.assertEqual(g.ask('What colour does Dana like?')[0],'gold')
        self.assertEqual(g.ask('What colour does Louis like?')[0],'Unknown')
        self.assertNotIn('Louis',g.people)

    def test_hops(self):
        g=self.history('Jin: Taro trusts Kai.')
        for _ in range(6):
            self.assertFalse(g.bank[15].any())
            g.tick()
        self.assertTrue(g.bank[15].any())
        branch=g.copy();branch.damage(range(16))
        self.assertEqual(branch.ask('Who does Taro trust?')[0],'Unknown')
        self.assertEqual(g.ask('Who does Taro trust?')[0],'Kai')

    def test_persistence(self):
        g=self.history('Lex: Darby likes red.','Lex: She lives in Perth.','Paola: Darby trusts Rune.')
        with tempfile.TemporaryDirectory() as d:
            file=Path(d)/'pending.npz'
            g.save(file);restored=Session.load(file)
            for s in (g,restored):
                self.assertEqual(s.tell('Paola: He helps her.')['person'],'Rune')
                self.assertEqual(s.ask('Who does Rune help?')[0],'Darby')
                s.reuse('Darby','Nova')
                self.assertEqual(s.ask('Who does Rune help?')[0],'Unknown')
                self.assertEqual(s.ask('Where does Nova live?')[0],'Unknown')
                self.assertFalse(s.pair)
                self.assertTrue(s.tell('Lex: Make that Sydney.')['error'])
            np.testing.assert_array_equal(g.bank,restored.bank)

    def test_contrast(self):
        g=self.history('Cam: Maia likes blue.','Cam: Sorry, I meant gold, not red.')
        self.assertEqual(g.ask('What colour does Maia like?')[0],'gold')
        self.assertNotIn('Cam',g.people)


if __name__=='__main__':unittest.main()
