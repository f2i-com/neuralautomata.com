"""Check symmetric comparison state, persistence and evidence routing."""
import unittest
from pathlib import Path
import tempfile
import json
from dialogue import Session, Reader, prior, LIMIT
from test_legacy import SharedWording, reports
from test_comparisons import Comparisons

PAIR='Nell: Rafi and Edda follow the same person.'
FACT='Uma: Rafi follows Anouk.'
OTHER='Kai: Rafi follows Zita.'
QUESTION='Who does Edda follow?'

def answer(g,name='Edda'):return g.copy().ask('Who does '+name+' follow?')[0]

class Symmetry(unittest.TestCase):
    def test_both_orders_and_checkpoints(self):
        old=prior.Session()
        old.feed(FACT+'\n'+PAIR)
        self.assertEqual(answer(old),'Unknown')
        for seed in range(1,6):
            for order in ('Rafi and Edda','Edda and Rafi'):
                for anchor,target in [('Rafi','Edda'),('Edda','Rafi')]:
                    g=Session(Reader(seed))
                    g.feed('Uma: '+anchor+' follows Anouk.')
                    line,=g.feed('Nell: '+order+' follow the same person.')
                    self.assertEqual((line['anchor'],line['recipient'],line['source']),(anchor,target,'Nell'))
                    self.assertEqual(answer(g,target),'Anouk')
                    self.assertFalse(g.pending_links)

    def test_late_evidence_writes_one_report(self):
        g=Session()
        first,=g.feed(PAIR)
        self.assertEqual((first['status'],first['act']),('waiting','aside'))
        self.assertEqual((g.people,g.sources),([],[]))
        self.assertEqual(answer(g),'Unknown')
        self.assertEqual(len(g.pending_links),1)
        self.assertNotIn('Anouk',json.dumps(g.pending_links))
        g.feed('Jin: Rafi trusts Pia.')
        self.assertEqual(answer(g),'Unknown')
        a,b=g.feed(FACT)
        self.assertEqual(reports([a,b]),[('Uma','Rafi','follows','Anouk'),('Nell','Edda','follows','Anouk')])
        self.assertEqual((b['turn'],b['linkTurn']),(2,0))
        self.assertEqual(b['evidence'],[dict(source='Uma',person='Rafi',value='Anouk')])
        g.feed('Uma: Rafi follows Ivo.')
        self.assertEqual(answer(g),'Anouk')

    def test_cancel_by_owner(self):
        for text in ['Nell: I take that back.', 'Nell: I retract that Edda and Rafi follow the same person.']:
            g=Session()
            g.feed(PAIR)
            g.feed('Fred: I take that back.')
            self.assertEqual(len(g.pending_links),1)
            line,=g.feed(text)
            self.assertEqual((line['status'],g.pending_links),('cancelled',[]))
            g.feed(FACT)
            self.assertEqual(answer(g),'Unknown')

    def test_weak_and_negative_are_never_pending(self):
        for s in ['No evidence Rafi and Edda follow the same person.',
                  'No way Rafi and Edda follow the same person.',
                  'I take back Rafi and Edda follow the same person.',
                  'I retract that Rafi and Edda follow the same person.',
                  'Unless Rafi and Edda follow the same person, they are different.',
                  'Rafi and Edda might follow the same person.',
                  'Do Rafi and Edda follow the same person?',
                  "Rafi and Edda don't follow the same person."]:
            g=Session()
            g.feed('Nell: '+s)
            self.assertEqual(g.pending_links,[],s)
            g.feed(FACT)
            self.assertEqual(answer(g),'Unknown',s)

    def test_dispute_and_withdrawal(self):
        g=Session()
        g.feed(FACT+'\n'+OTHER)
        line,=g.feed(PAIR)
        self.assertEqual((line['status'],answer(g)),('conflict','Unknown'))
        self.assertEqual(len(g.pending_links),1)
        self.assertFalse(reports(g.feed('Kai: I retract my claim that Rafi follows Anouk.')))
        self.assertEqual(answer(g,'Rafi'),'Conflict')
        gone,copy=g.feed('Kai: I retract my claim that Rafi follows Zita.')
        self.assertEqual((gone['act'],copy['source'],answer(g)),('withdraw','Nell','Anouk'))

    def test_when_both_known_leave_both_unchanged(self):
        for target,status in [('Anouk','agreed'),('Zita','conflict')]:
            g=Session()
            g.feed(FACT+'\nKai: Edda follows '+target+'.')
            line,=g.feed(PAIR)
            self.assertEqual((line['status'],line['act'],answer(g)),(status,'aside',target))
            self.assertEqual(g.pending_links,[])
            self.assertNotIn('Nell',g.sources)

    def test_cycle_reaches_fixed_point(self):
        g=Session()
        g.feed(PAIR+'\nBea: Edda and Léa follow the same person.\nMax: Léa and Rafi follow the same person.')
        self.assertEqual(len(g.pending_links),3)
        lines=g.feed(FACT)
        self.assertEqual(len(reports(lines)),3)
        self.assertEqual(g.pending_links,[])
        for p in ['Rafi','Edda','Léa']:self.assertEqual(answer(g,p),'Anouk')

    def test_duplicate_reverse_pair(self):
        g=Session()
        g.feed(PAIR+'\nNell: Edda and Rafi follow the same person.')
        self.assertEqual(len(g.pending_links),1)
        self.assertEqual(len(reports(g.feed(FACT))),2)

    def test_two_fields_resolve_separately(self):
        g=Session()
        g.feed('Nell: Rafi and Edda follow the same person and live in the same city.')
        self.assertEqual(len(g.pending_links),2)
        g.feed(FACT)
        self.assertEqual(answer(g),'Anouk')
        self.assertEqual([x['targetField'] for x in g.pending_links],['lives'])
        g.feed('Ana: Edda lives in Darwin.')
        self.assertEqual(g.ask('Where does Rafi live?')[0],'Darwin')

    def test_indirect_evidence(self):
        for form in ['I heard Rafi follows Anouk.', 'I heard that Rafi follows Anouk.',
                     'I read in the paper that Rafi follows Anouk.', 'I have Rafi down as following Anouk.',
                     'My notes say Rafi follows Anouk.']:
            g=Session()
            g.feed(PAIR+'\nUma: Maybe Rafi follows Pia.')
            self.assertEqual(answer(g),'Unknown')
            g.feed('Uma: '+form)
            self.assertEqual(answer(g),'Anouk',form)

    def test_branch_and_save(self):
        g=Session()
        g.feed(PAIR)
        other=g.copy()
        other.feed('Nell: I take that back.')
        self.assertNotEqual(g.pending_links,other.pending_links)
        with tempfile.TemporaryDirectory() as tmp:
            f=Path(tmp)/'state.npz'
            g.save(f)
            restored=Session.load(f)
            self.assertEqual(g.pending_links,restored.pending_links)
            self.assertEqual(reports(g.feed(FACT)),reports(restored.feed(FACT)))
            self.assertEqual(answer(restored),'Anouk')

    def test_reuse_invalidates_pending_address(self):
        for test in ['person','speaker']:
            g=Session()
            g.feed('Nell: Edda likes blue.\n'+PAIR)
            if test=='person':g.reuse('Edda','Julie')
            else:g.reuse_speaker('Nell','Ted')
            self.assertFalse(g.pending_links)
            g.feed(FACT)
            self.assertEqual(answer(g),'Unknown')

    def test_intervention(self):
        g=Session()
        g.feed(FACT+'\nUma: Edda helps Zita.')
        g.wait(6)
        damaged=g.copy()
        damaged.damage([15],permanent=True)
        self.assertFalse(reports(damaged.feed(PAIR)))
        changed=g.copy()
        changed.edit('Rafi','follows','Uma','Zita',range(16))
        changed.feed(PAIR)
        g.feed(PAIR)
        self.assertEqual((answer(g),answer(changed)),('Anouk','Zita'))

    def test_capacity(self):
        g=Session(capacity=2)
        g.feed(FACT)
        self.assertTrue(g.feed(PAIR)[0]['error'])
        self.assertNotIn('Edda',g.people)
        self.assertNotIn('Nell',g.sources)
        g=Session()
        for i in range(LIMIT+1):
            name='Val'+chr(97+i//26)+chr(97+i%26)
            line,=g.feed('Nell: Rafi and '+name+' follow the same person.')
        self.assertEqual(len(g.pending_links),LIMIT)
        self.assertEqual(line['status'],'capacity')

if __name__=='__main__':unittest.main()
