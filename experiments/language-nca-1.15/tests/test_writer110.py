"""Decision boundaries on the local 1.10 development examples."""
import unittest
from pathlib import Path
import sys

import torch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from writer110 import Writer110, resolve


class WriterTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.writer = Writer110()
        cls.registry = {'Alice': 'P0', 'Dana': 'P1'}

    def report(self, text):
        return self.writer.decode(text, self.registry, 'S1', 2018)

    def test_move_doubt_with_the_same_words(self):
        variants = ['Alice might live in Sydney, but Dana lives in Hobart.',
                    'Alice lives in Sydney, but Dana might live in Hobart.']
        for index, text in enumerate(variants):
            report = self.report(text)
            focus = report['claims'][index]
            self.assertEqual(focus['status'], 'ASK')
            self.assertIn('might', text[slice(*focus['cue'])])
            self.assertEqual(focus['candidate'][1:4], ['S1', f'P{index}', 'city'])
            self.assertIn(['Alice', 'Dana'][index], focus['question'])
            self.assertEqual(report['claims'][1-index]['status'], 'REVIEW')

    def test_reply_must_be_bound_to_an_open_question(self):
        report = self.report('Alice lives in Sydney, but Dana might live in Hobart.')
        for answers in [[], ['yes'], ['yes', 'yes'], [None, 'ok'], [None, 'yes', None]]:
            with self.assertRaises(ValueError):
                resolve(report, answers)
        for reply in ('no', 'unsure'):
            first, second = resolve(report, [None, reply])
            self.assertEqual(first['action'], ['WRITE', 'S1', 'P0', 'city', 'Sydney'])
            self.assertIsNone(second['action'])
            self.assertFalse(second['approved'])

    def test_competing_updates_held_together(self):
        report = self.report('Alice lives in Perth, but Alice lives in Sydney.')
        self.assertEqual([c['status'] for c in report['claims']], ['HOLD', 'HOLD'])
        self.assertEqual([r['action'] for r in resolve(report)], [None, None])

    def test_nearby_meanings_are_not_supported(self):
        for sentence in ('Alice visited Perth.', 'Alice bought a red shirt.', 'Alice met Dana.',
                         'It is false that Alice lives in Sydney.'):
            with self.subTest(sentence=sentence):
                self.assertEqual(self.report(sentence)['claims'][0]['status'], 'HOLD')

    def test_incomplete_or_mixed_input(self):
        for sentence in ('Dana.', 'Alice lives in Perth?', 'Alice said “Dana lives in Sydney.”',
                         'I retract that Alice lives in Perth and Dana lives in Hobart.'):
            report = self.report(sentence)
            self.assertTrue(report['reason'])
            self.assertEqual(resolve(report), [])


if __name__ == '__main__':
    unittest.main()
