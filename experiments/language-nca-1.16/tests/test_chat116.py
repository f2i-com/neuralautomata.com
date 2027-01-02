"""Exercise delayed decisions and the explicit approval boundary with disposable files."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import torch
from chat_review import Session116


WHAT_IF = 'If Alice moved from Perth to Sydney, we would need to update her address.'
SUGGEST = 'A friend suggested changing Perth to Sydney.'
ADOPT = 'I agree. Go ahead with that change.'
DECLINE = 'No, keep the original.'
CHANGE = 'Replace Perth with Sydney.'
CANCEL = 'Actually, leave it as it was.'
REVERSE = 'On second thought, go ahead.'


class Chat116Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'initial.json'
            first = Session116(xdb=path)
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
        self.chat = Session116(xdb=self.path)

    def send(self, text, *answers):
        remaining = list(answers)
        self.prompts = []

        def reply(question):
            self.prompts.append(question)
            self.assertTrue(remaining, 'Unexpected review prompt: ' + question)
            return remaining.pop(0)

        result = self.chat.send(text, reply)
        self.assertEqual(remaining, [])
        return '\n'.join(result)

    def undecided(self, *turns):
        draft = self.chat.pending['S0']
        self.assertEqual((draft.turns, draft.preview), (turns, ()))
        self.assertIn('No decided changes', self.send('Mia: /review'))
        self.assertIs(self.chat.pending['S0'], draft)
        self.assertEqual(self.path.read_bytes(), self.original)

    def test_hypothetical_stays_out_of_xdb(self):
        self.assertIn('hypothetical', self.send(WHAT_IF))
        self.undecided(WHAT_IF)
        self.assertIn(WHAT_IF, self.send('/pending'))
        self.assertIn('Perth', self.send('Where does Alice live?'))
        self.undecided(WHAT_IF)
        self.send('/cancel')
        self.assertFalse(self.chat.pending)

    def test_suggestion_accepted_then_approved_and_reopened(self):
        self.assertIn('suggestion', self.send('Mia: [2018] ' + SUGGEST))
        self.undecided(SUGGEST)
        self.assertIn('Perth → Sydney', self.send('Mia: ' + ADOPT))
        self.assertIn('Perth', self.send('Where does Alice live?'))
        self.assertEqual(self.path.read_bytes(), self.original)
        self.send('Mia: /review', 'approve')
        self.assertEqual(len(self.prompts), 1)
        self.assertIn(SUGGEST + '\n' + ADOPT, self.prompts[0])
        self.chat = Session116(xdb=self.path)
        original, update = self.chat.events
        self.assertEqual(original['action'][:4], update['action'][:4])
        self.assertEqual((original['year'], original['action'][4]), (2012, 'Perth'))
        self.assertEqual((update['year'], update['action'][4]), (2018, 'Sydney'))
        self.assertIn(SUGGEST + '\n' + ADOPT, update['text'])
        self.assertIn('Corrects XDB #1', update['text'])
        for key, value in [('person', 'Alice'), ('value', 'Sydney')]:
            lo, hi = update['spans'][key]
            self.assertEqual(update['text'][lo:hi], value)
        self.assertIn('Perth', self.send('As of 2017, where does Alice live?'))
        self.assertIn('Sydney', self.send('Where does Alice live?'))

    def test_decline_and_bare_replies_never_approve(self):
        self.send(SUGGEST)
        self.send(DECLINE)
        for token in ('yes', 'no', 'approve', 'skip'):
            self.assertIn('review prompt', self.send(token))
        self.undecided(SUGGEST, DECLINE)
        self.chat = Session116(xdb=self.path)
        self.assertFalse(self.chat.pending)
        self.assertIn('Perth', self.send('Where does Alice live?'))

    def test_cancel_then_reverse_and_skip(self):
        self.assertIn('Perth → Sydney', self.send(CHANGE))
        self.send(CANCEL)
        self.undecided(CHANGE, CANCEL)
        self.assertIn('Perth → Sydney', self.send(REVERSE))
        self.send('/review', 'skip')
        self.assertIn('\n'.join((CHANGE, CANCEL, REVERSE)), self.prompts[0])
        self.assertFalse(self.chat.pending)
        self.assertEqual(self.path.read_bytes(), self.original)

    def test_speaker_and_year_boundaries(self):
        self.send('Mia: [2018] ' + SUGGEST)
        self.send('Jin: ' + ADOPT)
        self.assertNotIn('S1', self.chat.pending)
        with self.assertRaisesRegex(ValueError, 'same year'):
            self.send('Mia: [2019] ' + ADOPT)
        self.undecided(SUGGEST)
        self.assertIn('Perth → Sydney', self.send('Mia: ' + ADOPT))
        self.assertIn('No draft', self.send('Jin: /review'))
        self.send('Mia: /cancel')
        self.assertEqual(self.path.read_bytes(), self.original)

    def test_stale_file_blocks_discussion_and_decision(self):
        self.send(SUGGEST)
        other = Session116(xdb=self.path)
        other.send('Jin: Orla likes red.')
        other.send('Jin: /review', lambda _: 'approve')
        changed = self.path.read_bytes()
        self.assertNotEqual(changed, self.original)
        with self.assertRaisesRegex(ValueError, 'file changed'):
            self.send('/review')
        self.send(ADOPT)
        with self.assertRaisesRegex(ValueError, 'file changed'):
            self.send('/review')
        self.assertEqual(changed, self.path.read_bytes())

    def test_question_without_a_name_leaves_a_decision_intact(self):
        self.send(CHANGE)
        draft = self.chat.pending['S0']
        self.send('Where does she live?')
        self.assertIs(self.chat.pending['S0'], draft)
        self.send('/review', 'skip')
        self.assertIn(CHANGE, self.prompts[0])
        self.assertEqual(self.path.read_bytes(), self.original)

    def test_withdrawal_does_not_retract_saved_history(self):
        self.send(CHANGE)
        text = 'I retract that change.'
        self.send(text)
        self.undecided(CHANGE, text)
        self.send('/cancel')
        with self.assertRaisesRegex(ValueError, 'retractions'):
            self.send('Retract the city.')
        self.assertEqual(self.path.read_bytes(), self.original)

    def test_city_with_punctuation_keeps_evidence(self):
        words='Replace Perth with Sydney, please.'
        self.send(words)
        self.assertEqual(self.path.read_bytes(),self.original)
        self.send('/review','approve')
        row=self.chat.events[-1]
        self.assertTrue(row['text'].startswith(words))
        self.assertEqual(row['text'][slice(*row['spans']['value'])],'Sydney')

    def test_withdraw_after_lookup_and_no_history_change(self):
        self.send(CHANGE)
        self.send('Where does Alice live?')
        self.send('Actually, cancel that.')
        self.assertIn('No decided changes', self.send('/review'))
        self.assertEqual(self.path.read_bytes(),self.original)

    def test_cancel_pending_fact(self):
        self.send('Alice likes red.')
        self.send('Actually, cancel that.')
        self.assertIn('No decided changes', self.send('/review'))
        self.assertEqual(self.path.read_bytes(),self.original)

    def test_targeted_cancellation_preserves_other_fact(self):
        self.send(CHANGE)
        self.send('Alice likes red.')
        self.send('Cancel the city change.')
        self.send('/review','approve')
        self.assertEqual(self.chat.events[-1]['action'][3:],['colour','red'])
        self.assertIn('Perth',self.send('Where does Alice live?'))

    def test_decision_withdrawn_at_prompt(self):
        self.send(SUGGEST)
        self.send(ADOPT)

        def withdraw(_):
            self.send(CANCEL)
            return 'approve'

        with self.assertRaisesRegex(ValueError, 'Pending turns changed'):
            self.chat.send('/review', withdraw)
        self.undecided(SUGGEST, ADOPT, CANCEL)


if __name__ == '__main__':
    unittest.main()
