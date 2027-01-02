"""Development examples with disposable XDB files. No challenge data."""
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import torch
from chat117 import Session117

OFFER = 'A friend suggested changing Perth to Sydney.'
REQUEST = 'Replace Perth with Sydney.'
OBJECT = 'I object to changing Perth to Sydney.'
LIFT = 'I withdraw my objection.'
CANCEL = 'I withdraw my request.'
ADOPT = 'I withdraw my objection. Go ahead with the change.'


class Chat117Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp)/'facts.json'
            session = Session117(xdb=path)
            session.send('Mia: [2012] Alice lives in Perth.')
            if path.exists():
                raise AssertionError('A draft reached disk before approval.')
            session.send('/review', lambda _: 'approve')
            cls.original = path.read_bytes()

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name)/'facts.json'
        self.path.write_bytes(self.original)
        self.chat = Session117(xdb=self.path)

    def send(self, text, *answers):
        remaining = list(answers)
        self.prompts = []
        def reply(prompt):
            self.prompts.append(prompt)
            self.assertTrue(remaining, 'Unexpected prompt: '+prompt)
            self.assertEqual(self.path.read_bytes(), self.original)
            return remaining.pop(0)
        output = self.chat.send(text, reply)
        self.assertFalse(remaining, 'Missing prompts')
        return '\n'.join(output)

    def begin(self, text=OFFER):
        self.send('Mia: [2018] '+text)
        self.assertIn(text, self.send('/pending'))
        self.assertEqual(self.path.read_bytes(), self.original)

    def test_same_opening_different_object(self):
        self.begin()
        self.assertIn('ASK', self.send(LIFT))
        self.send('/review', 'unsure')
        self.begin()
        self.send(CANCEL)
        self.assertIn('No decided changes', self.send('/review'))
        self.assertEqual(self.chat.pending['S0'].turns, (OFFER, CANCEL))
        self.assertEqual(self.path.read_bytes(), self.original)

    def test_clarification_and_approval_are_separate(self):
        for replies in [('no',), ('unsure',), ('yes', 'skip'), ('yes', 'cancel')]:
            with self.subTest(replies=replies):
                self.begin()
                self.assertIn('ASK', self.send(LIFT))
                self.send('/review', *replies)
                self.assertIn('yes/no/unsure', self.prompts[0])
                if len(replies)==2:
                    self.assertIn('approve/skip', self.prompts[1])
                self.assertFalse(self.chat.pending)
                self.assertEqual(self.path.read_bytes(), self.original)

    def test_approval_persists_evidence_and_history(self):
        self.begin()
        self.assertIn('ASK', self.send(LIFT))
        self.assertIn('Perth', self.send('Where does Alice live?'))
        for reply in ['yes','approve']:
            self.assertIn('review prompt', self.send(reply))
        self.send('/review', 'yes', 'approve')
        self.assertIn('Perth → Sydney', self.prompts[0])
        self.assertIn(OFFER+'\n'+LIFT, self.prompts[1])
        self.chat = Session117(xdb=self.path)
        first,second = self.chat.events
        self.assertEqual(first['action'][:4], second['action'][:4])
        self.assertEqual((first['year'],first['action'][4]), (2012,'Perth'))
        self.assertEqual((second['year'],second['action'][4]), (2018,'Sydney'))
        self.assertIn(OFFER+'\n'+LIFT, second['text'])
        self.assertIn('Corrects XDB #1', second['text'])
        for k,word in [('person','Alice'),('value','Sydney')]:
            self.assertEqual(second['text'][slice(*second['spans'][k])],word)
        self.assertIn('Perth',self.send('As of 2017, where does Alice live?'))
        self.assertIn('Sydney',self.send('Where does Alice live?'))

    def test_explicit_go_ahead_goes_to_review_only(self):
        self.begin(OBJECT)
        self.assertIn('No decided changes',self.send('/review'))
        self.assertIn('REVIEW',self.send(ADOPT))
        self.send('/review','skip')
        self.assertIn(OBJECT+'\n'+ADOPT,self.prompts[0])
        self.assertIn('approve/skip',self.prompts[0])
        self.assertEqual(self.path.read_bytes(),self.original)

    def test_retract_is_about_the_objection(self):
        self.begin()
        self.assertIn('ASK',self.send('I retract my objection.'))
        self.send('/review','no')
        self.assertEqual(self.path.read_bytes(),self.original)
        with self.assertRaisesRegex(ValueError,'retractions'):
            self.send('Retract the city.')

    def test_withdrawal_after_direct_instruction(self):
        for text in [CANCEL,CANCEL+' Keep the original.']:
            with self.subTest(text=text):
                self.begin(REQUEST)
                self.send(text)
                self.assertIn('No decided changes',self.send('/review'))
                self.assertEqual(self.path.read_bytes(),self.original)
                self.send('/cancel')

    def test_unchanged_speaker_and_year(self):
        self.begin()
        self.send('Jin: '+LIFT)
        self.assertEqual(self.chat.pending['S0'].turns,(OFFER,))
        with self.assertRaisesRegex(ValueError,'same year'):
            self.send('Mia: [2019] '+LIFT)
        self.assertIn('ASK',self.send('Mia: '+LIFT))
        self.send('Mia: /review','no')
        self.assertEqual(self.path.read_bytes(),self.original)

    def test_negated_and_reported_withdrawals_stay_open(self):
        for text in ['I did not withdraw my objection.',
                     'My friend withdrew her objection. She says to go ahead.']:
            with self.subTest(text=text):
                self.begin()
                self.send(text)
                self.assertIn('No decided changes',self.send('/review'))
                self.assertIn(text,self.send('/pending'))
                self.assertEqual(self.path.read_bytes(),self.original)
                self.send('/cancel')

    def test_contrast_identifies_the_withdrawn_item(self):
        self.begin()
        self.assertIn('ASK',self.send('I withdraw my objection, not my request.'))
        self.send('/review','no')
        self.begin()
        self.send('I withdraw my request, not my objection.')
        self.assertIn('No decided changes',self.send('/review'))
        self.assertEqual(self.path.read_bytes(),self.original)

    def test_stale_file_blocks_clarification(self):
        self.begin()
        self.send(LIFT)
        other = Session117(xdb=self.path)
        other.send('Jin: Orla likes red.')
        other.send('Jin: /review', lambda _: 'approve')
        changed = self.path.read_bytes()
        self.assertNotEqual(changed,self.original)
        with self.assertRaisesRegex(ValueError, 'file changed'):
            self.send('/review')
        self.assertEqual(self.path.read_bytes(), changed)

    def test_change_during_clarification_cannot_pass(self):
        self.begin()
        self.send(LIFT)
        def interrupt(_):
            self.send(CANCEL)
            return 'yes'
        with self.assertRaisesRegex(ValueError,'Pending turns changed'):
            self.chat.send('/review',interrupt)
        self.assertIn('No decided changes',self.send('/review'))
        self.assertEqual(self.path.read_bytes(),self.original)

if __name__ == '__main__':
    unittest.main()
