"""Offline checks using synthetic reports, the bundled models and the real XDB service."""
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import torch
import xdb18
from chat import FORMAT, Session, load_chat
from chat110 import Session110


MIXED = 'Maybe Alice lives in Perth and Orla likes green.'
BOTH = 'Maybe Alice lives in Perth and maybe Orla likes green.'
PAIR = 'Alice lives in Perth and Orla likes green.'


class ReviewTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / 'study.json'
        self.session = Session110(xdb=self.path)

    def send(self, text, *answers):
        replies = iter(answers)
        prompts = []

        def respond(message):
            prompts.append(message)
            return next(replies)

        self.session.send(text, respond)
        self.assertEqual(list(replies), [], 'Not all expected prompts appeared.')
        return prompts

    def test_negative_or_uncertain_replies_and_hold_never_append(self):
        with patch.object(xdb18, 'apply', side_effect=AssertionError('Unexpected XDB call')):
            self.send(BOTH, 'no', 'unsure')
            self.send('It is false that Alice lives in Perth.')
            self.send('Maybe Alice lives in Perth.', 'yes', 'skip')
            self.send('Maybe Alice lives in Perth.', 'yes', 'yes')
            self.send('Maybe Alice lives in Perth.', 'y')
            self.send('Alice lives in Perth.', '')
            self.send('yes')
            self.send('approve')
        self.assertFalse(self.path.exists())
        self.assertEqual(self.session.events, [])

    def test_each_question_and_approval_targets_only_its_claim(self):
        prompts = self.send('Jin: [2010] ' + BOTH, 'no', 'yes', 'approve')
        self.assertIn('Can you confirm that Alice lives in Perth?', prompts[0])
        self.assertIn('Can you confirm that Orla likes green?', prompts[1])
        self.assertIn('Jin · 2010 · Claim 2 · WRITE Orla', prompts[2])
        event, = self.session.events
        self.assertEqual(event['action'], ['WRITE', 'S1', self.session.registry['Orla'], 'colour', 'green'])
        self.assertEqual(event['year'], 2010)
        self.assertEqual(event['text'], '[2010] ' + BOTH + '\nCan you confirm that Orla likes green? Yes.')
        for key, value in [('person', 'Orla'), ('value', 'green')]:
            self.assertEqual(event['text'][slice(*event['spans'][key])], value)
        self.assertEqual(xdb18.apply(self.session.image, [])['events'], [event])

    def test_unconfirmed_claim_does_not_block_independent_review(self):
        prompts = self.send(MIXED, 'unsure', 'approve')
        self.assertEqual(len(prompts), 2)
        event, = self.session.events
        self.assertEqual(event['action'][3:], ['colour', 'green'])
        self.assertEqual(event['text'], MIXED)
        self.send(PAIR, 'approve', 'skip')
        self.assertEqual([e['action'][3] for e in self.session.events], ['colour', 'city'])

    def test_cancel_or_interrupt_discards_all_pending_approvals(self):
        self.send(PAIR, 'approve', 'cancel')
        self.send(BOTH, 'yes', '/cancel')
        self.send('yes')
        with self.assertRaises(EOFError):
            self.send(PAIR, 'approve', '/quit')
        with patch('builtins.input', side_effect=['approve', KeyboardInterrupt()]):
            with self.assertRaises(KeyboardInterrupt):
                self.session.send(PAIR)
        self.assertFalse(self.path.exists())
        self.assertIsNone(self.session.image)

    def test_batch_reopen_and_historical_reads(self):
        with patch.object(xdb18, 'apply', wraps=xdb18.apply) as apply:
            self.send('Mia: [2008] ' + PAIR, 'approve', 'approve')
            self.assertEqual(apply.call_count, 1)
        self.send('Mia: [2015] Alice lives in Sydney.', 'approve')
        saved = load_chat(self.path)
        self.assertEqual(saved['format'], FORMAT)
        self.assertEqual(saved['image']['count'], 3)
        original = self.path.read_bytes()
        reopened = Session110(xdb=self.path)
        self.assertEqual(reopened.events, self.session.events)
        for question, value in [('As of 2012, where does Alice live?', 'Perth'),
                                ('Where does Alice live?', 'Sydney')]:
            reopened.send(question, lambda _: self.fail('Questions must never request a write.'))
            self.assertEqual(reopened.last_trace[-1]['value'], value)
        self.assertEqual(original, self.path.read_bytes())

    def test_previous_wrapper_custom_sources_and_retraction(self):
        older = Session(['Lance', 'Alice'], ['Tess', 'Max'], self.path, confirm=lambda _: True)
        older.send('Tess: [2011] Alice lives in Perth.')
        self.assertEqual(len(older.events), 1)
        self.session = Session110(xdb=self.path)
        self.assertEqual(self.session.events, older.events)
        self.send('Max: [2012] Alice lives in Sydney.', 'approve')
        self.send('Max: [2013] I retract that Alice lives in Sydney.', 'skip')
        self.assertEqual(len(self.session.events), 2)
        self.send('Max: [2013] I retract that Alice lives in Sydney.', 'approve')
        reopened = Session(xdb=self.path)
        self.assertEqual(reopened.events[-1]['action'][:2], ['RETRACT', 'S1'])
        reopened.send('Where does Alice live?')
        self.assertEqual(reopened.last_trace[-1]['value'], 'Perth')
        with self.assertRaisesRegex(ValueError, 'Registry differs'):
            Session110(sources=['Tess', 'Jin'], xdb=self.path)

    def test_changed_file_cannot_be_overwritten_by_stale_review(self):
        other = Session110(xdb=self.path)

        def change_file(_):
            other.send('Orla likes green.', lambda _: 'approve')
            return 'approve'

        with self.assertRaisesRegex(ValueError, 'Chat file changed'):
            self.session.send('Alice lives in Perth.', change_file)
        self.assertEqual(self.session.events, [])
        self.assertEqual(Session110(xdb=self.path).events, other.events)

    def test_stale_in_memory_review_is_discarded(self):
        session = Session110()

        def invalidate(_):
            session.reset()
            return 'approve'

        with self.assertRaisesRegex(ValueError, 'Session changed'):
            session.send('Alice lives in Perth.', invalidate)
        self.assertEqual(session.events, [])

    def test_save_failure_preserves_timeline_and_file(self):
        self.send('Alice lives in Perth.', 'approve')
        before = self.path.read_bytes()
        with patch.object(xdb18, 'save_atomic', side_effect=OSError('save failed')):
            with self.assertRaisesRegex(OSError, 'save failed'):
                self.send(PAIR, 'approve', 'approve')
        self.assertEqual(len(self.session.events), 1)
        self.assertEqual(self.path.read_bytes(), before)

    def test_reject_unregistered_source_and_bad_date(self):
        for text in ('Tess: ' + PAIR, '[999] ' + PAIR, '[2010] [2020] ' + PAIR,
                     '[2010] Where does Alice live?'):
            with self.subTest(text=text), self.assertRaises(ValueError):
                self.send(text)
        self.assertFalse(self.path.exists())


if __name__ == '__main__':
    unittest.main()
