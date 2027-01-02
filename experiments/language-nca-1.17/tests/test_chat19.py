"""Test the uncertainty decision where it meets user review and persistent history."""
from pathlib import Path
import json
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch
import torch

if __name__ == '__main__':
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import chat
import xdb18
from writer18 import Writer18


class ContextualWrites(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / 'dialogue.json'

    def test_main_fact_and_aside_change_different_histories(self):
        review = Mock(return_value=True)
        s = chat.Session(xdb=self.path, confirm=review)
        s.send('Mia: [2008] Alice lives in Perth.')
        s.send('Mia: [2011] Alice is trusted by Lance.')
        before = self.path.read_bytes()
        with patch('chat.xdb18.apply') as storage:
            s.send('Mia: [2015] Alice lives in Sydney, as far as I know.')
            self.assertIsNone(s.last_decision['action'])
            self.assertEqual(s.last_decision['kind'], 'qualified')
            storage.assert_not_called()
        self.assertEqual(self.path.read_bytes(), before)
        self.assertEqual(review.call_count, 2)
        s.send('Where does the person Lance trusts live?')
        self.assertEqual([row['value'] for row in s.last_trace], ['P2', 'Perth'])
        s.send('Mia: [2018] I forget the street, but Alice lives in Sydney.')
        self.assertEqual(s.last_decision['action'], ['WRITE', 'S0', 'P2', 'city', 'Sydney'])
        self.assertEqual(s.last_decision['kind'], 'aside')
        scores = s.last_decision['scores']
        self.assertAlmostEqual(scores['assertion'], scores['clear'] + scores['aside'], places=5)
        self.assertIn('Model reading', review.call_args.args[0])
        s.send('Where does the person Lance trusts live?')
        self.assertEqual([row['value'] for row in s.last_trace], ['P2', 'Sydney'])
        s.send('As of 2012, where does Alice live?')
        self.assertEqual(s.last_trace[-1]['value'], 'Perth')
        self.assertEqual(review.call_count, 3)
        self.assertNotIn('as far as I know', self.path.read_text(encoding='utf8'))

    def test_qualified_source_then_direct_disagreement(self):
        review = Mock(return_value=True)
        s = chat.Session(xdb=self.path, confirm=review)
        s.send('Mia: [2018] Alice lives in Sydney.')
        with patch('chat.xdb18.apply') as storage:
            s.send('Jin: [2020] Alice lives in Hobart, per an anonymous tip.')
            self.assertIsNone(s.last_decision['action'])
            self.assertEqual(s.last_decision['kind'], 'source')
            storage.assert_not_called()
        review.assert_called_once()
        s.send('Where does Alice live?')
        self.assertEqual(s.last_trace[-1]['value'], 'Sydney')
        self.assertEqual(s.last_trace[-1]['sources'], ['S0'])
        s.send('Jin: [2021] Alice lives in Hobart.')
        s.send('Where does Alice live?')
        self.assertEqual(s.last_trace[-1]['value'], 'Conflict')
        self.assertEqual(set(s.last_trace[-1]['sources']), {'S0', 'S1'})
        s.send('Jin: [2022] I retract that Alice lives in Hobart.')
        self.assertEqual(review.call_count, 3)
        restored = chat.Session(xdb=self.path)
        self.assertEqual(len(restored.events), 3)
        for year, value in [(2020, 'Sydney'), (2021, 'Conflict'), (2022, 'Sydney')]:
            self.assertEqual(restored.timeline.at(year).read('P2', 'city'), value)
        self.assertNotIn('anonymous tip', self.path.read_text(encoding='utf8'))

    def test_preserve_reviewed_legacy_events_without_reclassification(self):
        # 1.8 accepted this qualified claim. Upgrading must not silently drop it.
        names = {'Alice': 'P7'}
        d = Writer18().decode('Alice lives in Sydney, as far as I know.', names, 'S0', 2010)
        self.assertTrue(d['approved'])
        saved = xdb18.apply(None, [d])
        legacy = dict(format='lnca-chat-1.8', registry=names, sources={'Mia': 'S0'}, image=saved['image'])
        self.path.write_text(json.dumps(legacy), encoding='utf8')
        before = self.path.read_bytes()
        review = Mock(return_value=True)
        s = chat.Session(xdb=self.path, confirm=review)
        self.assertEqual(s.events, saved['events'])
        self.assertEqual(s.grid.read('P7', 'city'), 'Sydney')
        self.assertEqual(self.path.read_bytes(), before)
        s.send('Mia: The teacher’s name is Alice.')
        review.assert_called_once()
        restored = chat.Session(xdb=self.path)
        self.assertEqual(restored.events[0], saved['events'][0])
        self.assertEqual(restored.grid.read('P7', 'job'), 'teacher')
        self.assertEqual(restored.grid.read('P7', 'city'), 'Sydney')
        self.assertEqual(json.loads(self.path.read_bytes())['format'], 'lnca-chat-1.8')


if __name__ == '__main__':
    unittest.main()
