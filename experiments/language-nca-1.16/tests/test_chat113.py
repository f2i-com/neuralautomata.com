"""Exercise the 1.13 chat, real model, shared Node adapter and disposable XDB files."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import torch
import xdb18
from chat112 import Session112
from chat113 import Session113


ORIGINAL = 'Mia: [2012] Alice lives in Perth.'
UPDATE = 'Mia: [2018] Correction, Alice lives in Sydney, not Perth.'
MAYBE = 'Mia: [2018] Maybe Alice lives in Sydney.'
DOUBT = 'Mia: I am unsure about where Alice lives.'
OTHER = 'Mia: I am unsure about where I parked.'


class SavedConversationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / 'chat.json'
        self.chat = Session113(xdb=self.path)

    def enter(self, text):
        return '\n'.join(self.chat.send(text, lambda _: self.fail('Unexpected approval prompt.')))

    def review(self, *answers, command='/review'):
        replies = iter(answers)
        self.prompts = []

        def prompt(message):
            self.prompts.append(message)
            return next(replies)

        messages = self.chat.send(command, prompt)
        self.assertEqual(list(replies), [])
        return '\n'.join(messages)

    def save_city(self):
        self.enter(ORIGINAL)
        self.assertFalse(self.path.exists())
        self.review('approve')
        self.assertEqual(self.chat.events[0]['action'][3:], ['city', 'Perth'])
        return self.path.read_bytes()

    def expect_city(self, city, year=None):
        self.enter(f'As of {year}, where does Alice live?' if year else 'Where does Alice live?')
        self.assertEqual(self.chat.last_year, year)
        self.assertEqual(self.chat.last_trace[-1]['value'], city)

    def test_correction_keeps_the_previous_event_and_timeline(self):
        before = self.save_city()
        original, = self.chat.events
        preview = self.enter(UPDATE)
        self.assertIn('CORRECTION', preview)
        self.assertIn('Perth → Sydney', preview)
        self.assertIn('XDB #1 · 2012', preview)
        self.expect_city('Perth')
        self.assertEqual(self.path.read_bytes(), before)
        self.review('approve', command='Mia: /review')
        self.assertIn('Perth → Sydney', self.prompts[0])
        self.assertIn('XDB #1 · 2012', self.prompts[0])
        self.assertIn('Mia · 2018', self.prompts[0])
        self.chat = Session113(xdb=self.path)
        old, new = self.chat.events
        self.assertEqual(old, original)
        self.assertEqual((new['seq'], new['year']), (2, 2018))
        self.assertEqual(new['action'][3:], ['city', 'Sydney'])
        self.assertIn(UPDATE.removeprefix('Mia: '), new['text'])
        self.assertIn('Corrects XDB #1', new['text'])
        self.expect_city('Unknown', 2011)
        self.expect_city('Perth', 2017)
        self.expect_city('Sydney', 2018)
        self.expect_city('Sydney')

    def test_reopen_short_correction_has_replayable_evidence(self):
        self.save_city()
        self.chat = Session113(xdb=self.path)
        self.enter('[2018] Actually, Sydney, not Perth.')
        self.review('approve')
        old, new = Session113(xdb=self.path).events
        self.assertEqual(old['action'][:4], new['action'][:4])
        self.assertIn('Actually, Sydney, not Perth.', new['text'])
        for key, literal in [('person', 'Alice'), ('value', 'Sydney')]:
            self.assertEqual(new['text'][slice(*new['spans'][key])], literal)

    def test_saved_doubt_never_appends_even_if_confirmed(self):
        before = self.save_city()
        self.chat = Session113(xdb=self.path)
        with patch.object(xdb18, 'apply', side_effect=AssertionError('Unexpected write')):
            for reply in ('yes', 'no', 'unsure'):
                with self.subTest(reply=reply):
                    self.assertIn('Check only', self.enter(DOUBT))
                    result = self.review(reply)
                    self.assertIn('XDB #1 · 2012', self.prompts[0])
                    self.assertIn('Alice lives in Perth', self.prompts[0])
                    self.assertIn('unchanged', result)
                    if reply == 'no':
                        self.assertIn('explicit correction', result)
                    self.assertFalse(self.chat.pending)
            self.enter(OTHER)
            self.assertFalse(self.chat.pending)
            self.review()
        self.assertEqual(self.path.read_bytes(), before)
        self.expect_city('Perth')

    def test_saved_check_and_unrelated_new_fact_are_reviewed_separately(self):
        self.save_city()
        self.enter(DOUBT)
        self.enter('Alice likes red.')
        result = self.review('no', 'approve')
        self.assertIn('explicit correction', result)
        self.assertIn('Alice lives in Perth', self.prompts[0])
        self.assertIn('WRITE Alice · colour', self.prompts[1])
        old, new = Session113(xdb=self.path).events
        self.assertEqual(old['action'][3:], ['city', 'Perth'])
        self.assertEqual(new['action'][3:], ['colour', 'red'])

    def test_each_change_in_a_mixed_draft_needs_approval(self):
        self.save_city()
        self.enter(UPDATE)
        self.enter('Alice works as a pilot.')
        self.review('skip', 'approve')
        self.assertIn('Perth → Sydney', self.prompts[0])
        self.assertIn('WRITE Alice · job', self.prompts[1])
        self.expect_city('Perth')
        old, new = Session113(xdb=self.path).events
        self.assertEqual(old['action'][3:], ['city', 'Perth'])
        self.assertEqual(new['action'][3:], ['job', 'pilot'])

    def test_ambiguous_short_or_backdated_correction_does_not_open_a_draft(self):
        self.save_city()
        self.enter('Dana lives in Perth.')
        self.review('approve')
        before = self.path.read_bytes()
        for text in ('Actually, Sydney, not Perth.',
                     '[2011] Correction, Alice lives in Sydney, not Perth.'):
            self.enter(text)
            self.assertFalse(self.chat.pending)
            self.review()
        self.assertEqual(self.path.read_bytes(), before)

    def test_tentative_replacement_needs_both_confirmation_and_approval(self):
        before = self.save_city()
        for answers in [('no',), ('unsure',), ('approve',), ('yes', 'skip'), ('yes', 'yes')]:
            with self.subTest(answers=answers):
                self.assertIn('ASK', self.enter(MAYBE))
                self.review(*answers)
                self.assertEqual(self.path.read_bytes(), before)
                self.assertFalse(self.chat.pending)
        self.enter(MAYBE)
        self.review('yes', 'approve')
        for prompt in self.prompts:
            self.assertIn('Perth → Sydney', prompt)
        self.assertIn('Yes.', self.chat.events[-1]['text'])
        self.expect_city('Sydney')

    def test_separate_speakers_cannot_edit_each_others_history(self):
        self.save_city()
        self.enter('Jin: I am unsure about where Alice lives.')
        self.enter('Jin: Actually, Sydney, not Perth.')
        self.assertFalse(self.chat.pending)
        self.enter('Jin: [2014] Alice lives in Darwin.')
        self.review('approve', command='Jin: /review')
        self.enter(UPDATE)
        self.enter('Jin: I am unsure about where Alice lives.')
        self.assertNotIn('Darwin', self.enter('Mia: /pending'))
        self.review('no', command='Jin: /review')
        self.assertIn('Darwin', self.prompts[0])
        self.assertNotIn('Perth', self.prompts[0])
        self.review('approve')
        self.assertEqual([(e['action'][1], e['action'][4]) for e in self.chat.events],
                         [('S0', 'Perth'), ('S1', 'Darwin'), ('S0', 'Sydney')])
        self.expect_city('Conflict')

    def test_questions_and_unprompted_replies_leave_draft_untouched(self):
        before = self.save_city()
        self.enter(UPDATE)
        draft = self.chat.pending['S0']
        for line in ('Alice lives in Sydney?', 'Where does Alice live', 'approve', 'yes', 'skip'):
            self.enter(line)
            self.assertIs(self.chat.pending['S0'], draft)
        self.enter('/cancel')
        self.review()
        self.assertEqual(self.path.read_bytes(), before)

    def test_cancel_discards_earlier_approvals_and_pending_doubt_still_works(self):
        self.enter('Alice lives in Perth.')
        self.enter('Alice likes red.')
        self.enter('I am unsure about Alice’s colour.')
        self.review('yes', 'approve', 'cancel')
        self.assertIn('Alice likes red', self.prompts[0])
        self.assertFalse(self.path.exists())
        self.assertFalse(self.chat.events)
        self.assertFalse(self.chat.pending)

    def test_stale_draft_rejected_if_only_the_prior_sequence_changes(self):
        before = self.save_city()
        self.enter(UPDATE)
        decode = self.chat.router.decode

        def changed(*args, **kwargs):
            report = decode(*args, **kwargs)
            claim, = report['claims']
            claim['previous'] = dict(claim['previous'], seq=9)
            return report

        with patch.object(self.chat.router, 'decode', changed):
            with self.assertRaisesRegex(ValueError, 'Proposals changed'):
                self.enter('/review')
        self.assertEqual(self.path.read_bytes(), before)

    def test_cancel_during_approval_cannot_commit_a_stale_draft(self):
        before = self.save_city()
        self.enter(UPDATE)

        def cancel(_):
            self.enter('/cancel')
            return 'approve'

        with self.assertRaisesRegex(ValueError, 'Pending turns changed'):
            self.chat.send('/review', cancel)
        self.assertEqual(self.path.read_bytes(), before)

    def test_external_write_before_or_during_review_cannot_be_overwritten(self):
        self.save_city()
        self.enter(UPDATE)
        other = Session113(xdb=self.path)
        other.send('Jin: Alice likes red.')

        def concurrent(_):
            other.send('Jin: /review', lambda __: 'approve')
            return 'approve'

        with self.assertRaisesRegex(ValueError, 'Chat file changed'):
            self.chat.send('/review', concurrent)
        self.enter(UPDATE)
        with self.assertRaisesRegex(ValueError, 'Chat file changed'):
            self.enter('/review')
        self.assertEqual(other.events, Session113(xdb=self.path).events)
        self.assertEqual(len(self.chat.events), 1)

    def test_older_chat_preserves_custom_registry_on_reopen(self):
        older = Session112(names=['Alice', 'Ada'], sources=['Lee', 'Jo'], xdb=self.path)
        older.send('Jo: [2012] Alice lives in Perth.')
        older.send('Jo: /review', lambda _: 'approve')
        self.chat = Session113(xdb=self.path)
        self.assertEqual(self.chat.registry, older.registry)
        self.assertEqual(self.chat.sources, older.sources)
        self.enter('Jo: [2018] Correction, Alice lives in Sydney, not Perth.')
        self.review('approve', command='Jo: /review')
        self.assertEqual(self.chat.events[-1]['action'][1], 'S1')
        self.expect_city('Sydney')


if __name__ == '__main__':
    unittest.main()
