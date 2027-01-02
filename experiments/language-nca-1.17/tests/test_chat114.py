"""End-to-end message, approval and recovery tests with disposable SoftN XDB files."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import torch
from chat114 import Session114


class Chat114Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / 'study.json'
        self.chat = Session114(xdb=self.path)

    def send(self, text, *answers):
        replies = iter(answers)
        self.prompts = []

        def reply(question):
            self.prompts.append(question)
            return next(replies)

        result = self.chat.send(text, reply)
        self.assertEqual(list(replies), [])
        return '\n'.join(result)

    def save_city(self):
        self.send('Mia: [2012] Alice lives in Perth.')
        self.assertFalse(self.path.exists())
        self.send('Mia: /review', 'approve')
        return self.path.read_bytes()

    def test_short_direction_review_and_reopen(self):
        before = self.save_city()
        for message in ('Perth, not Sydney.', 'Replace Sydney with Perth.'):
            self.assertIn('already on file', self.send('Mia: [2018] ' + message))
            self.assertFalse(self.chat.pending)
        self.assertIn('Perth → Sydney', self.send('Mia: [2018] Sydney, not Perth.'))
        self.assertIn('Perth', self.send('Where does Alice live?'))
        self.assertEqual(self.path.read_bytes(), before)
        self.send('Mia: /review', 'approve')
        self.assertIn('2012 · Alice · city · Perth → Sydney', self.prompts[0])
        self.chat = Session114(xdb=self.path)
        original, updated = self.chat.events
        self.assertEqual(original['action'][:4], updated['action'][:4])
        self.assertEqual(updated['year'], 2018)
        self.assertIn('Corrects XDB #1', updated['text'])
        self.assertIn('Perth', self.send('As of 2017, where does Alice live?'))
        self.assertIn('Sydney', self.send('Where does Alice live?'))
        self.assertIn('Sydney → Perth', self.send('Replace Sydney with Perth.'))
        self.send('/review', 'skip')
        self.assertEqual(len(self.chat.events), 2)

    def test_relationship_direction_and_confirmation(self):
        self.send('Alice trusts Vera.')
        self.send('/review', 'approve')
        before = self.path.read_bytes()
        self.assertIn('Vera → Otis', self.send('Maybe Otis, not Vera.'))
        self.send('/review', 'yes', 'skip')
        self.assertIn('approve/skip/cancel', self.prompts[1])
        self.assertEqual(self.path.read_bytes(), before)
        self.assertIn('Alice · trusts · Vera → Otis', self.send('Otis, not Vera.'))
        self.send('/review', 'approve')
        self.assertIn('Alice trusts Otis', self.send('Who does Alice trust?'))

    def test_unrelated_comment_and_check_only(self):
        before = self.save_city()
        self.send("I can't remember where I parked.")
        self.assertFalse(self.chat.pending)
        self.assertIn('Check only · XDB #1', self.send("I can't remember where Alice lives."))
        self.send('/review', 'no')
        self.assertEqual(len(self.prompts), 1)
        self.assertEqual(self.path.read_bytes(), before)

    def test_followup_selects_one_draft_claim(self):
        self.send('Orla lives in Perth.')
        self.send('Orla likes red.')
        self.send("I can't remember where I parked.")
        self.assertEqual([v[3] for v in self.chat.pending['S0'].preview], ['REVIEW', 'REVIEW'])
        preview = self.send("I can't remember where Orla lives.")
        self.assertIn('1. ASK · Orla lives in Perth', preview)
        self.assertIn('2. REVIEW · Orla likes red', preview)
        self.send('/review', 'no', 'approve')
        event, = self.chat.events
        self.assertEqual(event['action'][3:], ['colour', 'red'])

    def test_ambiguous_saved_values_exclude_the_edit(self):
        self.save_city()
        self.send('Dana lives in Perth.')
        self.send('/review', 'approve')
        before = self.path.read_bytes()
        self.send('Sydney, not Perth.')
        self.assertFalse(self.chat.pending)
        self.assertEqual(self.path.read_bytes(), before)


if __name__ == '__main__':
    unittest.main()
