"""Offline checks of the frozen short-plan model and the actual cellular reader."""
import json
import random
import unittest

import torch

from lnca.cells import Grid
from lnca.examples import generate
from lnca.io import digest
from lnca.planner import Planner, load_planner, plan
from lnca.tokens import ROOT


class TestPlanner(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        threads = torch.get_num_threads()
        cls.addClassCleanup(torch.set_num_threads, threads)
        torch.set_num_threads(2)
        frozen = json.loads((ROOT/'freeze.json').read_text(encoding='utf8'))
        name = 'weights/extended-11.npz'
        if digest(ROOT/name) != frozen[name]:
            raise ValueError('Unexpected planner checkpoint')
        cls.planner = Planner(load_planner(ROOT/name))
        cls.registry = {'Táris':'P9'}

    def predict(self, text):
        return self.planner.infer([(text, self.registry)])[0][0]

    def test_constraints(self):
        for invalid in ([], ['P9','STOP'], ['P9','city'], ['P2','city','STOP'],
                        ['P9','city','trusts','STOP'], ['P9','unknown','STOP'],
                        ['P9']+['helps']*7+['STOP']):
            self.assertIsNone(plan(invalid, self.registry), invalid)
        for text in ('', 'a '*81, 'a'*41):
            self.assertRaises(ValueError, self.predict, text)

    def test_short_training_generator(self):
        depths = set()
        for _, reg, goal in generate(random.Random(11), 512):
            self.assertEqual(plan(goal, reg), (goal[0], goal[1:-1]))
            depths.add(len(goal)-2)
        self.assertEqual(depths, {1,2,3})

    def test_repeated_verbs_at_untrained_depths(self):
        for depth in (4,5,6):
            text = 'Where does '+'the person '*(depth-1)+'Táris '+'trusts '*(depth-1)+'live?'
            expected = ['trusts']*(depth-1)+['city']
            self.assertEqual(self.predict(text), ('P9',expected))
        self.assertIsNone(self.predict('Where does '+'the person '*6+'Táris '+'trusts '*6+'live?'))

    def test_dynamic_address_and_early_stopping(self):
        query = self.predict('Where does the person the person the person Táris trusts trusts trusts live?')
        g = Grid()
        for person,target in [('P9','P3'),('P3','P7'),('P7','P2'),('P8','P1')]:
            g.write('S0',person,'trusts',target)
        g.write('S0','P2','city','Perth')
        g.write('S0','P1','city','Hobart')
        self.assertEqual([t['value'] for t in g.trace(*query)], ['P3','P7','P2','Perth'])
        g.write('S0','P3','trusts','P8')
        path = g.trace(*query)
        self.assertEqual([t['person'] for t in path], ['P9','P3','P8','P1'])
        self.assertEqual(path[-1]['value'], 'Hobart')
        g.write('S1','P3','trusts','P7')
        self.assertEqual([t['value'] for t in g.trace(*query)], ['P3','Conflict'])
        g.retract('S0','P3','trusts')
        g.retract('S1','P3','trusts')
        self.assertEqual([t['value'] for t in g.trace(*query)], ['P3','Unknown'])


if __name__=='__main__':
    unittest.main()
