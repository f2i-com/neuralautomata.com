"""Time selection and source-isolated historical memory."""
import unittest
from unittest.mock import patch
import torch
from reader17 import Reader17
from history17 import Timeline,snapshot
from chat import Session,execute

class HistoryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.model=Reader17()
        cls.s=Session()
    def setUp(self):self.s.reset()

    def test_backdated_writes(self):
        h=Timeline()
        for y,v in [(2019,'Perth'),(2004,'Sydney'),(2012,'Hobart'),(2012,'Darwin'),(None,'Hobart')]:
            h.append(y,('WRITE','S1','P2','city',v))
        for y,v in [(2003,'Unknown'),(2004,'Sydney'),(2011,'Sydney'),(2012,'Darwin'),(2025,'Perth'),(None,'Hobart')]:
            self.assertEqual(h.at(y).read('P2','city'),v)
            self.assertEqual(h.at(y).trace('P2',['city']),snapshot(h.events,y,False).trace('P2',['city']))
        self.assertEqual(h.at(2012).updates,3*16*7)

    def test_correction_and_conflict(self):
        s=self.s
        for q in ['Mia: In 2005, Orla lived in Perth.','Jin: [2010] Orla lives in Sydney.',
                  'Jin: [2013] I retract that Orla lives in Sydney.','Mia: [2015] Orla lives in Hobart.']:
            s.send(q)
        for year,val in [(2004,'Unknown'),(2009,'Perth'),(2012,'Conflict'),(2013,'Perth'),(2015,'Hobart')]:
            s.send(f'Where did Orla live in {year}?')
            self.assertEqual(s.last_trace[-1]['value'],val)
        s.send('Mia: [2007] Orla lives in Darwin.')
        s.send('Where did Orla live in 2009?')
        self.assertEqual(s.last_trace[-1]['value'],'Darwin')
        s.send('Question 2012: where does Orla live?')
        self.assertEqual(s.last_trace[-1]['value'],'Hobart')

    def test_two_hops_use_one_date(self):
        s=self.s
        for q in ['Mia: [2007] Lance trusts Orla.','Mia: [2008] Orla lives in Perth.',
                  'Mia: [2015] Lance trusts Alice.','Mia: [2016] Orla lives in Hobart.',
                  'Mia: [2016] Alice lives in Sydney.']:
            s.send(q)
        s.send('Where did the person Lance trusted live in 2012?')
        self.assertEqual([t['value'] for t in s.last_trace],[s.registry['Orla'],'Perth'])
        s.send('Where does the person Lance trusts live?')
        self.assertEqual([t['value'] for t in s.last_trace],[s.registry['Alice'],'Sydney'])

    def test_follow_up_preserves_time(self):
        self.s.send('Mia: [2020] Lance lives in Perth.')
        self.s.send('Where did Orla live in 2012?')
        self.s.send('And Lance?')
        self.assertEqual(self.s.last_year,2012)
        self.assertEqual(self.s.last_trace[-1]['value'],'Unknown')

    def test_undated_and_multiple_years(self):
        with patch.object(self.s.timeline,'at') as mock:
            for q in ['Where did Orla live?', 'For question 2012, where did Orla live?',
                      'Where did Orla live in 2012 and in 2014?']:
                self.assertIn('Unsupported',self.s.send(q)[0])
            mock.assert_not_called()

    def test_misordered_events_do_not_change_inverse_read(self):
        log=[[2017,'WRITE','S0','P1','trusts','P0'],[2010,'WRITE','S0','P1','trusts','P2'],
             [2012,'WRITE','S1','P0','trusts','P2']]
        for y,expected in [(2012,['P0','P1']),(2021,['P0'])]:
            for g in [snapshot(log,y),snapshot(log,y,False)]:
                path=execute(g,('P2',['inverse:trusts']),['P0','P1','P2'])
                self.assertEqual(path[0]['value'],expected)

    def test_time_selector_invariance(self):
        reg={'Orla':'P7'}
        fmt='For ticket {}, where did Orla live in {}?'
        rows=list(self.model.details([(fmt.format(i,j),reg) for i,j in
                                       [(2012,2021),(2021,2012),(2012,2012)]]))
        for row,year in zip(rows,[2021,2012,2012]):
            self.assertEqual(row['plan'],('P7',['city']))
            self.assertEqual(row['year'],year)
            self.assertEqual([n['kind'] for n in row['numbers']],['identifier','year'])
            self.assertAlmostEqual(row['support'],rows[0]['support'],places=5)

    def test_failed_report_is_atomic(self):
        h=Timeline()
        for bad in [True,'2012',20,2010.5]:
            with self.assertRaises(ValueError):h.append(bad,('WRITE','S0','P1','city','Perth'))
        with self.assertRaises(ValueError):h.append(2012,('WRITE','S0','P1','city','doctor'))
        self.assertFalse(h.events)
        self.assertEqual(h.current.nbytes,0)

    def test_no_history_leak_across_reset(self):
        self.s.send('Mia: [2008] Orla lives in Perth.')
        self.s.reset()
        self.s.send('Where did Orla live in 2012?')
        self.assertEqual(self.s.last_trace[-1]['value'],'Unknown')
