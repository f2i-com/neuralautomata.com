"""Focused checks of comparison semantics and causal interventions before a lookup."""
import unittest
import tempfile
from pathlib import Path
from dialogue import Session, Reader
from previous.dialogue import prior
from test_legacy import SharedWording, reports

INTRO='Gwen: Mara trusts Ivo and follows Zita.'
COPY='Sanjay: Orla follows the same person as Mara.'
QUERY='Who does Orla follow?'

class Comparisons(unittest.TestCase):
    def setUp(self):
        self.g=Session()
        self.g.feed(INTRO)

    def test_anchor_is_not_the_target(self):
        old=prior.Session()
        old.feed(INTRO+'\n'+COPY)
        self.assertEqual(old.ask(QUERY)[0],'Mara')
        for seed in range(1,6):
            g=Session(Reader(seed))
            rows=g.feed(INTRO+'\n'+COPY)
            self.assertEqual(reports(rows)[-1],('Sanjay','Orla','follows','Zita'))
            self.assertEqual(rows[-1]['evidence'],[{'source':'Gwen','value':'Zita'}])
            self.assertEqual(rows[-1]['anchor'],'Mara')
            self.assertEqual(g.ask(QUERY)[0],'Zita')
            self.assertEqual(g.ask('Who does Orla trust?')[0],'Unknown')

    def test_inflight_writes_and_multiple_queries(self):
        g=Session()
        rows=g.feed('Tom: Mara follows Zita and Orla follows the same person as Mara and Téo helps whoever Orla follows.')
        self.assertEqual(reports(rows),[('Tom','Mara','follows','Zita'),('Tom','Orla','follows','Zita'),
                                      ('Tom','Téo','helps','Zita')])
        self.assertEqual(g.ticks,3+2*7)
        self.assertEqual(g.ask('Who does Téo help?')[0],'Zita')

    def test_distant_field_and_cross_field(self):
        g=self.g
        for i in range(20):g.feed('Jin: Hugo follows Lina.')
        self.assertEqual(g.frames[-1]['turn'],20)
        line,=g.feed('Anil: Orla trusts whoever Mara follows.')
        self.assertEqual((line['targetField'],line['destinationField']),('follows','trusts'))
        self.assertEqual(g.ask('Who does Orla trust?')[0],'Zita')

    def test_two_distinct_named_anchors(self):
        g=self.g
        g.feed('Leo: Fara works as a pilot.\nDeb: Cian lives in Perth.\n'
               'Mika: Léa lives in the same city as Cian and has the same job as Fara.')
        self.assertEqual(g.ask('Where does Léa live?')[0],'Perth')
        self.assertEqual(g.ask("What is Léa's job?")[0],'pilot')

    def test_group_and_echo(self):
        for text in ['Orla and Téo follow the same person as Mara.',
                     'Orla follows the same person as Mara, and so does Téo.']:
            g=self.g.copy()
            g.feed('Sanjay: '+text)
            self.assertEqual(g.ask('Who does Téo follow?')[0],'Zita')
            self.assertEqual(g.ask(QUERY)[0],'Zita')

    def test_passive_and_pronoun(self):
        g=self.g
        g.feed('Sanjay: The person Mara follows is also trusted by Orla.')
        self.assertEqual(g.ask('Who does Orla trust?')[0],'Zita')
        g.feed('Sanjay: I follow the same person as Mara.')
        self.assertEqual(g.ask('Who does Sanjay follow?')[0],'Zita')

    def test_consensus_and_conflict(self):
        g=self.g
        g.feed('Tim: Mara follows Zita.')
        line,=g.copy().feed(COPY)
        self.assertEqual([e['source'] for e in line['evidence']],['Gwen','Tim'])
        g.feed('Tim: Mara follows Ivo.')
        line,=g.feed(COPY)
        self.assertEqual((line['act'],line['status']),('aside','conflict'))
        self.assertNotIn('Orla',g.people)
        self.assertNotIn('Sanjay',g.sources)
        g.feed('Tim: I take that back.')
        g.feed(COPY)
        self.assertEqual(g.ask(QUERY)[0],'Zita')

    def test_pending_reply_has_to_match(self):
        g=self.g
        g.feed('Lee: Who does Orla follow?')
        self.assertEqual(g.copy().feed('Téo: Same job as Mara.')[0]['status'],'ambiguous')
        g.feed('Téo: The same person as Mara.')
        self.assertEqual(g.ask(QUERY)[0],'Zita')

    def test_snapshot_and_retraction(self):
        g=self.g
        g.feed(COPY)
        g.feed('Gwen: Mara follows Ivo.')
        self.assertEqual(g.ask(QUERY)[0],'Zita')
        g.feed('Sanjay: I take that back.')
        self.assertEqual(g.ask(QUERY)[0],'Unknown')
        self.assertEqual(g.ask('Who does Mara follow?')[0],'Ivo')

    def test_rejection_keeps_old_value(self):
        g=self.g
        g.feed('Sanjay: Orla follows Tim.')
        for msg in ["Orla doesn't follow the same person as Mara.",
                    "Maybe Orla follows the same person as Mara.",
                    "Orla follows the same person as Mara?",
                    "I heard Orla follows the same person as Mara.",
                    "Orla follows the same person as Xavier."]:
            self.assertFalse(reports(g.feed('Sanjay: '+msg)))
            self.assertEqual(g.copy().ask(QUERY)[0],'Tim')
        self.assertNotIn('Xavier',g.people)

    def test_readout_interventions(self):
        self.g.wait(6)
        for cells,expected in [([0],'Zita'),([15],'Unknown'),(range(16),'Ivo')]:
            g=self.g.copy()
            g.edit('Mara','follows','Gwen','Ivo',cells)
            g.feed(COPY)
            self.assertEqual(g.ask(QUERY)[0],expected)
        g=self.g.copy()
        g.damage([15],permanent=True)
        self.assertEqual(g.feed(COPY)[0]['status'],'unknown')
        self.assertNotIn('Orla',g.people)

    def test_input_control_reads_edit(self):
        g=Session(comparison='input')
        g.feed(INTRO)
        g.wait(6)
        g.edit('Mara','follows','Gwen','Ivo',[0])
        g.feed(COPY)
        self.assertEqual(g.ask(QUERY)[0],'Ivo')

    def test_checkpoint_and_reuse(self):
        g=self.g
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/'grid.npz'
            g.save(path)
            branch=Session.load(path)
        branch.feed(COPY)
        self.assertEqual(branch.ask(QUERY)[0],'Zita')
        g.reuse('Zita','Ana')
        self.assertEqual(g.feed(COPY)[0]['status'],'unknown')
        self.assertNotIn('Orla',g.people)

    def test_capacity_and_disagreement(self):
        g=Session(capacity=3)
        g.feed(INTRO)
        self.assertTrue(g.feed(COPY)[0]['error'])
        self.assertNotIn('Sanjay',g.sources)
        g=self.g
        g.feed('Ana: Orla follows Ivo.')
        g.feed(COPY)
        self.assertEqual(g.ask(QUERY)[0],'Conflict')
        g.feed('Sanjay: Orla follows Ivo.')
        self.assertEqual(g.ask(QUERY)[0],'Ivo')

if __name__=='__main__':unittest.main()
