"""Reviewed, speaker-specific follow-ups with the real writer and temporary XDB files."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import torch
import xdb18
from chat110 import Session110
from chat111 import Session111


CITY = 'Alice lives in Sydney.'
CHATTER = 'Thanks for waiting.'
JOB = 'Dana works as an artist.'
FOLLOWUP = 'The city is right, but I am not sure about the job.'


class LaterChatTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / 'chat.json'
        self.chat = Session111(xdb=self.path)

    def queue(self, speaker='Mia', *turns):
        for text in ['/begin [2018]', *(turns or [CITY, CHATTER, JOB])]:
            self.chat.send(f'{speaker}: {text}', lambda _: self.fail('Premature review'))

    def later(self, *replies, speaker='Mia', message=FOLLOWUP):
        prompts, answers = [], iter(replies)

        def reply(prompt):
            prompts.append(prompt)
            return next(answers)

        self.chat.send(f'{speaker}: /later {message}', reply)
        self.assertEqual(list(answers), [])
        return prompts

    def test_delay_confirmation_selective_review_and_reopen(self):
        self.queue('Jin')
        self.assertFalse(self.path.exists())
        self.assertIn(CHATTER, self.chat.send('/pending')[0])
        prompts = self.later('yes', 'skip', 'approve', speaker='Jin')
        self.assertIn('Can you confirm that Dana works as an artist?', prompts[0])
        self.assertIn('Jin · 2018 · Claim 1 · WRITE Alice', prompts[1])
        self.assertIn('Jin · 2018 · Claim 2 · WRITE Dana', prompts[2])
        self.assertFalse(self.chat.pending)
        saved = Session111(xdb=self.path)
        event, = saved.events
        self.assertEqual(event['action'], ['WRITE', 'S1', saved.registry['Dana'], 'job', 'artist'])
        self.assertEqual(event['year'], 2018)
        self.assertEqual(event['text'], '[2018] ' + '\n'.join(
            [CITY, CHATTER, JOB, FOLLOWUP, 'Can you confirm that Dana works as an artist? Yes.']))
        for key, word in [('person', 'Dana'), ('value', 'artist')]:
            self.assertEqual(event['text'][slice(*event['spans'][key])], word)
        self.assertFalse(saved.pending)

    def test_only_saved_changes_visible_to_reader(self):
        Session110(xdb=self.path).send('Mia: [2012] Alice lives in Perth.', lambda _: 'approve')
        self.chat = Session111(xdb=self.path)
        self.queue()
        before = self.path.read_bytes()
        self.chat.send('Where does Alice live?')
        self.assertEqual(self.chat.last_trace[-1]['value'], 'Perth')
        self.assertEqual(self.path.read_bytes(), before)
        self.later('unsure', 'approve')
        saved = Session111(xdb=self.path)
        self.assertEqual([r['action'][-1] for r in saved.events], ['Perth', 'Sydney'])
        for q, value in [('As of 2017, where does Alice live?', 'Perth'),
                         ('Where does Alice live?', 'Sydney')]:
            saved.send(q)
            self.assertEqual(saved.last_trace[-1]['value'], value)

    def test_speaker_isolation_and_cancel(self):
        self.queue()
        with self.assertRaises(ValueError):
            self.chat.send('Jin: /later ' + FOLLOWUP)
        self.queue('Jin', 'Orla likes green.', 'Lance trusts Vera.')
        self.later('no', 'approve')
        event, = self.chat.events
        self.assertNotIn('Orla', event['text'])
        self.assertEqual(event['action'][1], 'S0')
        self.assertEqual(set(self.chat.pending), {'S1'})
        self.assertIn('Orla', self.chat.send('/pending')[0])
        self.chat.send('Jin: /cancel')
        self.assertFalse(self.chat.pending)

    def test_cancel_or_interrupt_discards_even_earlier_approvals(self):
        with patch.object(xdb18, 'apply', side_effect=AssertionError('Unexpected storage')):
            self.queue()
            self.later('yes', 'approve', 'cancel')
            self.assertFalse(self.chat.pending)
            self.queue()
            with self.assertRaises(EOFError):
                self.later('yes', 'approve', '/quit')
            self.assertFalse(self.chat.pending)
            self.queue()
            self.later('yes', 'yes')
            self.assertFalse(self.chat.pending)
        self.assertFalse(self.path.exists())

    def test_old_reply_cannot_confirm_changed_evidence(self):
        self.queue()

        def interrupt(_):
            self.chat.send('Mia: One more detail.')
            return 'yes'

        with self.assertRaisesRegex(ValueError, 'Pending turns changed'):
            self.chat.send('Mia: /later ' + FOLLOWUP, interrupt)
        self.assertIn('One more detail.', self.chat.send('/pending')[0])
        self.assertFalse(self.path.exists())

    def test_external_change_cancels_commit(self):
        self.queue()
        other = Session110(xdb=self.path)

        def interrupt(prompt):
            if 'approve/skip' in prompt:
                other.send('Orla likes green.', lambda _: 'approve')
                return 'approve'
            return 'unsure'

        with self.assertRaisesRegex(ValueError, 'Chat file changed'):
            self.chat.send('Mia: /later ' + FOLLOWUP, interrupt)
        self.assertEqual(Session111(xdb=self.path).events, other.events)
        self.assertFalse(self.chat.events)

    def test_invalid_input_leaves_queue_intact(self):
        self.queue()
        before = self.chat.send('/pending')
        for line in ['Mia: /begin [2019]', 'Jin: /begin [99]', 'Mia: /later Which job?',
                     'Mia: [2013] ' + CITY, 'Mia: I retract that ' + CITY,
                     'Dana works as an artist.', 'Mia: /later', 'Jin: ' + JOB,
                     'Tess: /cancel', '/later ' + FOLLOWUP, 'approve', 'Mia: Jin: ' + JOB,
                     'Mia: ' + JOB + '\nJin: ' + CITY]:
            with self.subTest(line=line), self.assertRaises(ValueError):
                self.chat.send(line, lambda _: self.fail('Unexpected review'))
        self.assertEqual(self.chat.send('/pending'), before)
        self.assertFalse(self.path.exists())

    def test_new_claim_does_not_enter_as_late_qualifier(self):
        self.queue()
        before = self.chat.send('/pending')
        result = self.chat.send('Mia: /later Orla likes green.', lambda _: self.fail('Unexpected review'))
        self.assertIn('No changes', result[0])
        self.assertEqual(before, self.chat.send('/pending'))
        with self.assertRaises(ValueError):
            self.chat.send('Mia: Alice lives in Perth.')
        self.assertEqual(before, self.chat.send('/pending'))
        self.assertFalse(self.path.exists())

    def test_reversed_qualifier_targets_city(self):
        self.queue()
        prompts = self.later('unsure', 'skip', message='The job is right, but I am not sure about the city.')
        self.assertIn('Can you confirm that Alice lives in Sydney?', prompts[0])
        self.assertIn('Claim 2 · WRITE Dana', prompts[1])
        self.assertFalse(self.path.exists())

    def test_six_claim_limit(self):
        self.queue('Mia', CITY, CHATTER, JOB, 'Orla likes green.', 'Lance trusts Vera.',
                   'Mara helps Rafi.', 'Otis follows Edda.')
        with self.assertRaisesRegex(ValueError, 'Six facts'):
            self.chat.send('Mia: Vera lives in Hobart.')
        self.assertEqual(self.chat.pending['S0'].facts, 6)
        self.chat.send('Mia: /cancel')
        self.assertFalse(self.path.exists())

    def test_turn_bounds_and_fact_minimum(self):
        self.queue('Mia', CITY)
        with self.assertRaises(ValueError):
            self.chat.send('Mia: /later ' + FOLLOWUP)
        for _ in range(10):
            self.chat.send('Mia: ' + CHATTER)
        self.chat.send('Mia: ' + JOB)
        with self.assertRaises(ValueError):
            self.chat.send('Mia: ' + CHATTER)
        self.assertFalse(self.path.exists())


if __name__ == '__main__':
    unittest.main()
