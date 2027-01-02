"""Run the terminal writer, review and XDB replay using disposable files."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import torch
from chat115 import Session115


QUOTED = 'Replace "Perth" with "Sydney".'
REPORTED = 'Jin said, "Replace Perth with Sydney."'
MIXED = 'Did I say Perth? Sorry, I meant Sydney.'
QUESTION = 'Did I say Perth or Sydney?'


class Chat115Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'initial.json'
            first = Session115(xdb=path)
            first.send('Mia: [2012] Alice lives in Perth.')
            if path.exists():
                raise AssertionError('Storage changed before review')
            first.send('Mia: /review', lambda _: 'approve')
            cls.original = path.read_bytes()

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / 'study.json'
        self.path.write_bytes(self.original)
        self.chat = Session115(xdb=self.path)

    def send(self, text, *answers):
        remaining = iter(answers)
        self.prompts = []

        def reply(question):
            self.prompts.append(question)
            return next(remaining)

        result = self.chat.send(text, reply)
        self.assertEqual(list(remaining), [])
        return '\n'.join(result)

    def verify_evidence(self, message):
        self.chat = Session115(xdb=self.path)
        original, update = self.chat.events
        self.assertEqual(original['action'][:4], update['action'][:4])
        self.assertEqual((original['year'], original['action'][4]), (2012, 'Perth'))
        self.assertEqual((update['year'], update['action'][4]), (2018, 'Sydney'))
        self.assertIn(message, update['text'])
        self.assertIn('Corrects XDB #1', update['text'])
        for key, value in [('person', 'Alice'), ('value', 'Sydney')]:
            lo, hi = update['spans'][key]
            self.assertEqual(update['text'][lo:hi], value)
        self.assertIn('Perth', self.send('As of 2017, where does Alice live?'))
        self.assertIn('Sydney', self.send('Where does Alice live?'))

    def test_quoted_values_and_reported_speech(self):
        self.send('Mia: ' + REPORTED)
        self.assertFalse(self.chat.pending)
        self.assertIn('Perth → Sydney', self.send('Mia: [2018] ' + QUOTED))
        draft = self.chat.pending['S0']
        self.send('Mia: Jin said: "Replace Perth with Sydney."')
        self.assertIs(self.chat.pending['S0'], draft)
        self.assertEqual(self.path.read_bytes(), self.original)
        self.send('Mia: /review', 'approve')
        self.assertIn(QUOTED, self.prompts[0])
        self.assertNotIn('Jin said', self.prompts[0])
        self.verify_evidence(QUOTED)

    def test_mixed_turn_is_a_correction_but_question_alone_is_read_only(self):
        with patch.object(self.chat, '_read', wraps=self.chat._read) as read:
            self.assertIn('Perth → Sydney', self.send('Mia: [2018] ' + MIXED))
            read.assert_not_called()
            draft = self.chat.pending['S0']
            self.send(QUESTION)
            read.assert_called_once_with(QUESTION)
            self.assertIs(self.chat.pending['S0'], draft)
        self.assertIn('Perth', self.send('Where does Alice live?'))
        self.assertEqual(self.path.read_bytes(), self.original)
        self.send('/review', 'approve')
        self.verify_evidence(MIXED)

    def test_message_colon_preserves_evidence(self):
        text = 'Correction: ' + QUOTED
        self.assertIn('Perth → Sydney', self.send('Mia: [2018] ' + text))
        self.send('/review', 'approve')
        self.verify_evidence(text)

    def test_reversal_and_skip(self):
        self.send('Choose Perth and leave out Sydney.')
        self.assertFalse(self.chat.pending)
        self.assertIn('Perth → Sydney', self.send('Choose Sydney and leave out Perth.'))
        self.send('/review', 'skip')
        self.assertEqual(self.path.read_bytes(), self.original)

    def test_speaker_boundaries_and_stale_drafts(self):
        with self.assertRaisesRegex(ValueError, 'speaker'):
            self.send('Mo: ' + QUOTED)
        self.send('Jin: ' + QUOTED)
        self.assertFalse(self.chat.pending)
        self.send(QUOTED)
        self.assertIn('Perth', self.send('/pending'))
        other = Session115(xdb=self.path)
        other.send('Jin: Orla likes red.')
        other.send('Jin: /review', lambda _: 'approve')
        changed = self.path.read_bytes()
        self.assertNotEqual(changed, self.original)
        with self.assertRaisesRegex(ValueError, 'file changed'):
            self.send('/review')
        self.assertEqual(self.prompts, [])
        self.assertEqual(changed, self.path.read_bytes())

    def test_pending_draft_kept_after_a_report_and_an_ordinary_read(self):
        self.send('Orla lives in Hobart.')
        draft = self.chat.pending['S0']
        self.send(REPORTED)
        self.assertIn('Perth', self.send('Where does Alice live?'))
        self.assertIs(self.chat.pending['S0'], draft)
        self.send('/cancel')
        self.assertFalse(self.chat.pending)
        self.assertEqual(self.path.read_bytes(), self.original)


if __name__ == '__main__':
    unittest.main()
