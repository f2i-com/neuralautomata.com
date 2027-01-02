"""Offline 1.12 integration tests with real models and disposable XDB files."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import torch
import xdb18
from chat110 import Session110
from chat112 import Session112


CITY = 'Alice lives in Sydney.'
COLOUR = 'Alice likes red.'
CHAT = 'Thanks for waiting.'
DOUBT = 'I am unsure about Alice’s colour.'


class ConversationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / 'conversation.json'
        self.chat = Session112(xdb=self.path)

    def append(self, *lines):
        for text in lines:
            self.chat.send(text, lambda _: self.fail('Review began without a request.'))

    def review(self, *answers, command='/review'):
        replies = iter(answers)
        prompts = []

        def prompt(message):
            prompts.append(message)
            return next(replies)

        self.chat.send(command, prompt)
        self.assertEqual(list(replies), [])
        return prompts

    def test_plain_conversation_doubt_and_persistence(self):
        self.append('[2018] ' + CITY, COLOUR, CHAT, DOUBT)
        result = self.chat.last_decision
        self.assertEqual([r['kind'] for r in result['routes']], ['FACT', 'FACT', 'CHAT', 'FOLLOWUP'])
        self.assertEqual([c['status'] for c in result['claims']], ['REVIEW', 'ASK'])
        self.assertFalse(self.path.exists())
        prompts = self.review('unsure', 'approve')
        self.assertIn('Can you confirm that Alice likes red?', prompts[0])
        self.assertIn('WRITE Alice · city', prompts[1])
        saved = Session112(xdb=self.path)
        event, = saved.events
        self.assertEqual(event['year'], 2018)
        self.assertEqual(event['text'], '[2018] ' + '\n'.join([CITY, COLOUR, CHAT, DOUBT]))
        self.assertEqual(event['action'][3:], ['city', 'Sydney'])
        saved.send('Where does Alice live')
        self.assertEqual(saved.last_trace[-1]['value'], 'Sydney')
        saved.send('What colour does Alice like?')
        self.assertEqual(saved.last_trace[-1]['value'], 'Unknown')
        self.assertFalse(saved.pending)

    def test_followup_applies_only_to_earlier_facts(self):
        self.append(COLOUR, DOUBT, CITY)
        prompts = self.review('yes', 'approve', 'skip')
        self.assertIn('Alice likes red', prompts[0])
        event, = self.chat.events
        self.assertEqual(event['action'][3:], ['colour', 'red'])
        self.assertTrue(event['text'].endswith('Can you confirm that Alice likes red? Yes.'))

    def test_pending_questions_are_read_only_even_without_punctuation(self):
        self.append(CITY)
        before = self.chat.pending.copy()
        for question in ['Where does Alice live', 'Jin: Where does Alice live?', 'Does Alice like red',
                         'Is Alice in Sydney', 'Alice lives in Perth?', 'Who trusts Ada?']:
            self.append(question)
            self.assertEqual(self.chat.pending, before)
        self.assertFalse(self.path.exists())
        self.assertFalse(self.chat.events)

    def test_dated_update_does_not_leak_into_earlier_snapshot(self):
        self.append('[2010] Alice lives in Perth.')
        self.review('approve')
        self.append('[2019] ' + CITY)
        self.append('Where does Alice live?')
        self.assertEqual(self.chat.last_trace[-1]['value'], 'Perth')
        self.review('approve')
        self.append('As of 2012, where does Alice live?')
        self.assertEqual(self.chat.last_trace[-1]['value'], 'Perth')
        self.append('Where does Alice live?')
        self.assertEqual(self.chat.last_trace[-1]['value'], 'Sydney')

    def test_interleaving_and_cancel(self):
        self.append('Mia: ' + CITY, 'Jin: ' + COLOUR, 'Jin: ' + DOUBT)
        self.assertNotIn(COLOUR, self.chat.send('Mia: /pending')[0])
        self.assertIn(COLOUR, self.chat.send('Jin: /pending')[0])
        self.review('approve')
        self.assertEqual(set(self.chat.pending), {'S1'})
        event, = self.chat.events
        self.assertEqual(event['action'][1], 'S0')
        self.assertEqual(event['text'], CITY)
        self.append('Jin: /cancel')
        self.assertFalse(self.chat.pending)

    def test_one_fact_and_custom_registry(self):
        self.assertTrue({'Ada', 'Bea'}.issubset(self.chat.registry))
        self.chat = Session112(names=['Ada', 'Bea'], sources=['Lee', 'Jo'], xdb=self.path)
        self.append('Jo: Bea helps Ada.')
        self.review('approve', command='Jo: /review')
        event, = Session112(xdb=self.path).events
        self.assertEqual(event['action'], ['WRITE', 'S1', self.chat.registry['Bea'],
                                           'helps', self.chat.registry['Ada']])

    def test_turn_and_fact_limits(self):
        self.append(CITY, COLOUR, 'Alice works as a pilot.', 'Alice trusts Dana.',
                    'Alice follows Orla.', 'Alice helps Vera.')
        self.assertEqual(len(self.chat.pending['S0'].preview), 6)
        draft = self.chat.pending['S0']
        self.append('Dana lives in Darwin.')
        self.assertIs(draft, self.chat.pending['S0'])
        self.append(*(CHAT for _ in range(6)))
        self.assertEqual(len(self.chat.pending['S0'].turns), 12)
        self.append('Where does Alice live')
        with self.assertRaises(ValueError):
            self.append(CHAT)
        self.assertFalse(self.path.exists())

    def test_no_pending_input_and_out_of_context_replies(self):
        self.append(CHAT, DOUBT, '/review', 'yes', 'approve')
        self.assertFalse(self.chat.pending)
        self.append(CITY)
        self.append('approve', 'yes', 'skip', 'unsure', 'cancel')
        self.assertEqual(self.chat.pending['S0'].turns, (CITY,))
        self.assertFalse(self.path.exists())

    def test_review_cancellation_and_interruption(self):
        with patch.object(xdb18, 'apply', side_effect=AssertionError('Unexpected storage')):
            for reply in ['cancel', 'yes', '', '/quit']:
                self.append(CITY, COLOUR)
                if reply == '/quit':
                    with self.assertRaises(EOFError):
                        self.review('approve', reply)
                else:
                    self.review('approve', reply)
                self.assertFalse(self.chat.pending)
        self.assertFalse(self.path.exists())

    def test_callback_cannot_approve_stale_evidence(self):
        self.append(CITY, COLOUR, DOUBT)

        def change(_):
            self.append(CHAT)
            return 'yes'

        with self.assertRaisesRegex(ValueError, 'Pending turns changed'):
            self.chat.send('/review', change)
        self.assertEqual(self.chat.pending['S0'].turns[-1], CHAT)
        self.assertFalse(self.path.exists())

    def test_changing_file_during_review_cannot_replace_it(self):
        self.append(CITY)
        other = Session112(xdb=self.path)
        other.send(COLOUR)

        def change(_):
            other.send('/review', lambda __: 'approve')
            return 'approve'

        with self.assertRaisesRegex(ValueError, 'Chat file changed'):
            self.chat.send('/review', change)
        self.assertEqual(other.events, Session112(xdb=self.path).events)
        self.assertFalse(self.chat.events)

    def test_invalid_and_conflicting_turns_leave_pending_draft(self):
        self.append('[2019] ' + CITY)
        before = self.chat.pending.copy()
        for line in ['[2018] ' + COLOUR, 'Jin: [90] ' + COLOUR, 'Nobody: ' + CITY,
                     CITY + '\n' + COLOUR, '/later ' + DOUBT, 'Mia: Jin: ' + CITY,
                     'Alice lives in Perth. ' * 11]:
            with self.subTest(line=line), self.assertRaises(ValueError):
                self.append(line)
        self.append('Alice lives in Perth.')
        self.assertEqual(self.chat.pending, before)
        self.assertFalse(self.path.exists())

    def test_previous_chat_wrapper_keeps_its_registry(self):
        older = Session110(xdb=self.path)
        older.send(CITY, lambda _: 'approve')
        session = Session112(xdb=self.path)
        self.assertEqual(older.registry, session.registry)
        self.assertEqual(older.events, session.events)
        self.assertNotIn('Ada', session.registry)


if __name__ == '__main__':
    unittest.main()
