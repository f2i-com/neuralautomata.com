"""Tests cover inference, controls, live state, causal timing and clean slot reuse."""
import tempfile
import unittest
from pathlib import Path
import numpy as np
from recall import Network,Session,REL
from study import PEOPLE,SRC,VAL,tell,seed_board
from language import NAMES,SPEAKERS,examples,normalize,tokens,IDS,encode


class TestRecall(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.net=Network()
        cls.full,cls.truth=seed_board(cls.net)

    def test_split(self):
        seen=set()
        for split,(seed,n) in enumerate([(72001,16384),(72002,1200),(72003,2400)]):
            names=set(map(normalize,NAMES[split]+SPEAKERS[split]))
            self.assertFalse(names.intersection(IDS))
            self.assertFalse(seen.intersection(names))
            seen.update(names)
            for text,roles,act,r in examples(seed,n,split):
                if split==0:
                    parts=tokens(text)
                    name=parts[roles.index(2)] if 2 in roles else parts[roles.index(1)]
                    self.assertNotEqual(NAMES[0].index(name)%6,r)
        self.assertEqual(encode('Zoë trusts Émile.'),encode('Frey trusts Enid.'))

    def test_dispute(self):
        g=Session(self.net)
        for s in SRC:
            self.assertFalse(tell(g,s,'Zoë',3,'Émile')['error'])
        self.assertEqual(g.ask('Who does Zoë trust?')[0],'Émile')
        self.assertTrue(tell(g,'Ingrid','Zoë',3,'Will')['error'])
        self.assertNotIn('Will',g.people)
        tell(g,SRC[2],'Zoë',3,'Will')
        self.assertEqual(g.ask('Who does Zoë trust?')[0],'Conflict')
        tell(g,SRC[2],'Zoë',3,None)
        self.assertEqual(g.ask('Who does Zoë trust?')[0],'Émile')
        self.assertEqual(g.ask('Who does Zoë help?')[0],'Unknown')
        self.assertEqual(g.ask('What does someoneelse like?')[0],'Unknown')
        self.assertEqual(len(g.people),3)

    def test_spelling(self):
        g=Session(self.net)
        g.tell('Elif: Zoë likes gold.')
        self.assertEqual(g.ask('What colour does ZOE\u0308 like?')[0],'gold')
        self.assertEqual(g.ask("What's her favourite colour?")[0],'gold')
        g.tell('Elif: Zoe likes blue.')
        self.assertEqual(len(g.people),2)
        with self.assertRaises(ValueError):g.ask('Where does she live?')
        self.assertEqual(g.ask('What colour does Zoe like?')[0],'blue')
        self.assertEqual(g.ask('What colour does Zoë like?')[0],'gold')

    def test_no_accidental_write(self):
        g=Session(self.net)
        g.tell('Yara: Iris likes gold.')
        for text in ['Yara: If Iris likes red.',"Yara: Iris doesn't like gold.",
                     'Yara: Iris likes blue and green.', 'Yara: Iris likes blue?',
                     'Yara: Iris likes','Yara: Iris likes rice.']:
            self.assertTrue(g.tell(text)['error'],text)
        self.assertEqual(g.ask('What color does Iris like?')[0],'gold')
        g.tell('Yara: Iris likes red.')
        self.assertEqual(g.ask('What color does Iris like?')[0],'red')

    def test_timing(self):
        g=Session(self.net)
        g.tell('Elif: Nia lives in Sydney.')
        for _ in range(6):
            self.assertFalse(g.bank[15].any());g.tick()
        self.assertTrue(g.bank[15].any())
        g.tick((0,1,0,3,-1))
        for _ in range(6):
            self.assertNotEqual(g.phase[6][3] if g.phase[6] else -1,3)
            g.tick()
        self.assertEqual(g.phase[6],(0,1,0,3,-1))

    def test_projection_and_damage(self):
        g=self.full.copy();other=self.full.copy()
        tell(other,SRC[0],PEOPLE[0],0,'green')
        other.wait(6)
        donor=other.bank.copy()
        g.transplant(other,PEOPLE[0],'likes',SRC[0],[0])
        target=self.full.bank.copy()
        target[0,0,0,0]=donor[0,0,0,0]
        np.testing.assert_array_equal(g.bank,target)
        np.testing.assert_array_equal(other.bank,donor)
        self.assertEqual(g.board()[0,0],'red')
        g.wait(64)
        self.assertEqual(g.board()[0,0],'green')
        for permanent,exchange,want in [(False,True,'green'),(False,False,'Unknown'),(True,True,'Unknown')]:
            h=g.copy();h.exchange=exchange;h.damage([15],permanent)
            self.assertEqual(h.query(PEOPLE[0],'likes')[0],want)
        g.damage(range(16));g.wait(64)
        self.assertTrue((g.board()=='Unknown').all())

    def test_cleanup(self):
        g=self.full.copy()
        self.assertTrue(tell(g,SRC[0],'Alda',0,'blue')['error'])
        # A message is in flight that stores Will as the value in another row.
        g.tell(f'{SRC[4]}: Bill helps Will.')
        g.reuse('Will','Alda')
        self.assertFalse(g.bank[:,14].any())
        self.assertFalse(g.bank[...,26].any())
        g.tell('Jin: Alda lives in Sydney.')
        with tempfile.TemporaryDirectory() as path:
            p=Path(path)/'session.npz'
            g.save(p)
            other=Session.load(p,self.net)
            before=other.board()
            self.assertEqual(other.ask('What colour does Will like?')[0],'Unknown')
            self.assertEqual(other.ask('Where does Alda live?')[0],'Sydney')
            self.assertEqual(other.ask('Who does Bill help?')[0],'Unknown')
            other.wait(128)
            self.assertEqual((other.board()[14]=='Unknown').sum(),5)
            np.testing.assert_array_equal(before,other.board())
            np.testing.assert_array_equal(g.board(),other.board())

    def test_live(self):
        for seed in range(1,6):
            g=self.full.copy();g.net=Network(seed)
            for k in range(64):
                i,r=k%16,k%6
                self.assertEqual(g.query(PEOPLE[i],REL[r])[0],self.truth[i,r])
            np.testing.assert_array_equal(self.full.bank,g.bank)


if __name__=='__main__':unittest.main()
