"""Development cases for binding a decision to one saved event, without writing XDB."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import torch
from lnca.tokens import FIELDS
from writer116 import Writer116, reviewed116, resolve


REG = {'Mara': 'P0', 'Rafi': 'P1', 'Otis': 'P2', 'Juno': 'P3'}
CITY = 'A colleague suggested replacing Perth with Sydney.'
COMMIT = 'Use Sydney.'
LEAVE = 'Actually, keep Perth for Mara.'


def saved(seq=1, *, source='S0', person='P0', field='city', value='Perth', year=2010):
    return dict(seq=seq, year=year, action=['WRITE', source, person, field, value])


class Decision116Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        cls.model = Writer116()

    def decode(self, *turns, events=None, source='S0', year=2018):
        history = [saved()] if events is None else events
        original = deepcopy(history)
        raw = self.model.decode(list(turns), REG, source, year, history)
        report = reviewed116(raw, REG)
        self.assertEqual(history, original, 'Inference changed the supplied ledger.')
        return report

    def assert_no_change(self, report):
        self.assertEqual(report['claims'], [])
        self.assertEqual(resolve(report), [])

    def assert_review(self, report, prior, target):
        claim, = report['claims']
        self.assertEqual((claim['mode'], claim['status']), ('correction', 'REVIEW'))
        self.assertEqual(claim['previous'], prior)
        self.assertEqual(claim['candidate'], prior['action'][:4] + [target])

    def test_one_bound_replacement_in_every_field(self):
        changes = dict(city=('Perth', 'Sydney'), colour=('blue', 'green'), job=('artist', 'pilot'),
                       trusts=('Rafi', 'Otis'), helps=('Otis', 'Juno'), follows=('Juno', 'Rafi'))
        self.assertEqual(set(changes), set(FIELDS))
        for field, (old, new) in changes.items():
            with self.subTest(field=field):
                prior = saved(field=field, value=REG.get(old, old))
                idea = f'A colleague suggested replacing {old} with {new}.'
                self.assert_no_change(self.decode(idea, events=[prior]))
                report = self.decode(idea, 'I agree. Go ahead with that change.', events=[prior])
                self.assert_review(report, prior, REG.get(new, new))
                row, = resolve(report)
                self.assertTrue(row['text'].startswith(report['text']))
                self.assertIn('Corrects XDB #1', row['text'])
                for key, label in [('person', 'Mara'), ('value', new)]:
                    start, end = row['spans'][key]
                    self.assertEqual(row['text'][start:end], label)
                # The implicit decision supplies no literal replacement.
                self.assertLessEqual(row['spans']['value'][1], len(idea))

    def test_no_decision_on_a_possibility_or_another_persons_preference(self):
        for turns in [
            ('Imagine Mara moved from Perth to Sydney.',),
            (CITY, 'I might do that.'),
            (CITY, 'They want to go ahead.'),
            (CITY, 'Yes.'),
            (CITY, 'I changed my mind.'),
        ]:
            with self.subTest(turns=turns):
                self.assert_no_change(self.decode(*turns))

    def test_cancel_and_restore_one_decision(self):
        self.assert_review(self.decode(CITY, COMMIT), saved(), 'Sydney')
        self.assert_no_change(self.decode(CITY, COMMIT, 'Cancel that.'))
        self.assert_no_change(self.decode(CITY, COMMIT, LEAVE))
        self.assert_review(self.decode(CITY, COMMIT, LEAVE, 'I choose Sydney.'), saved(), 'Sydney')

    def test_only_the_current_speakers_record_can_be_corrected(self):
        first = saved()
        second = saved(2, source='S1', person='P1')
        self.assert_no_change(self.decode(CITY, COMMIT, events=[first], source='S1'))
        for speaker, prior in [('S0', first), ('S1', second)]:
            with self.subTest(source=speaker):
                report = self.decode(CITY, COMMIT, events=[first, second], source=speaker)
                self.assert_review(report, prior, 'Sydney')

    def test_future_event_blocks_a_backdated_change_to_the_same_field(self):
        earlier = saved()
        newer = saved(2, year=2022, value='Darwin')
        self.assert_no_change(self.decode(CITY, COMMIT, events=[earlier, newer]))
        other = saved(2, year=2022, field='job', value='pilot')
        self.assert_review(self.decode(CITY, COMMIT, events=[earlier, other]), earlier, 'Sydney')

    def test_shared_old_value_needs_an_unambiguous_subject(self):
        events = [saved(), saved(2, person='P1')]
        self.assert_no_change(self.decode(CITY, COMMIT, events=events))
        for name, prior in zip(('Mara', 'Rafi'), events):
            with self.subTest(person=name):
                idea = f'A colleague suggested replacing Perth with Sydney for {name}.'
                self.assert_review(self.decode(idea, COMMIT, events=events), prior, 'Sydney')

    def test_explicit_reporter_is_not_the_subject(self):
        prior = saved()
        idea = 'Juno suggested replacing Perth with Sydney for Mara.'
        self.assert_no_change(self.decode(idea))
        self.assert_review(self.decode(idea, COMMIT), prior, 'Sydney')


if __name__ == '__main__':
    unittest.main()
