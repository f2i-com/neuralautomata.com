"""Regression tests for shared wording. Run python -B -m unittest -v test_recall."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np

from dialogue import Reader, Session


CLAIM = 'Ken: Jules likes blue.'
ECHO = 'Mai: So does Saskia.'
QUESTION = 'What colour does Saskia like?'


def reports(lines):
    return [(r['source'], r['person'], r['relation'], r['value'])
            for r in lines if r['act']=='report' and not r['error']]


class SharedWording(unittest.TestCase):
    def setUp(self):
        self.g = Session()

    def refused(self, g, text=ECHO):
        people, sources = g.people.copy(), g.sources.copy()
        lines = g.feed(text)
        self.assertTrue(lines)
        self.assertEqual([line['act'] for line in lines], ['aside'])
        self.assertEqual((g.people, g.sources), (people, sources))
        self.assertEqual(g.frames, [])

    def test_original_question_across_checkpoints(self):
        for seed in range(1, 6):
            with self.subTest(seed=seed):
                g = Session(Reader(seed))
                lines = g.feed('Jules likes blue and so does Saskia')
                self.assertEqual(reports(lines), [('Narrator', p, 'likes', 'blue')
                                                  for p in ('Jules', 'Saskia')])
                self.assertEqual(lines[1]['fromTurn'], 0)
                self.assertEqual(g.ask(QUESTION)[0], 'blue')
                self.assertEqual(g.ask('What colour does Jules like?')[0], 'blue')

    def test_multiple_recipients_then_group(self):
        g = self.g
        lines = g.feed('Ken: Jules likes blue, and so do Saskia and Zoë.')
        self.assertEqual(reports(lines), [('Ken', p, 'likes', 'blue')
                                          for p in ('Jules', 'Saskia', 'Zoë')])
        self.assertEqual(reports(g.feed('Mai: They all live in Perth.')),
                         [('Mai', p, 'lives', 'Perth') for p in ('Jules', 'Saskia', 'Zoë')])
        self.assertEqual(g.ask('Where does Jules live?')[0], 'Perth')
        self.assertEqual(g.ask('Where does Zoë live?')[0], 'Perth')

    def test_group_includes_original_and_echo_subject(self):
        g = self.g
        g.feed('Ken: Jules likes blue and so does Saskia.')
        self.assertEqual(reports(g.feed('Mai: They both live in Perth.')),
                         [('Mai', p, 'lives', 'Perth') for p in ('Jules', 'Saskia')])

    def test_local_scope_cannot_bridge_turns(self):
        g = Session(mode='local')
        g.feed(CLAIM)
        self.refused(g)
        self.assertEqual(g.ask(QUESTION)[0], 'Unknown')
        g.feed('Ken: Jules likes blue and so does Saskia.')
        self.assertEqual(g.ask(QUESTION)[0], 'blue')

    def test_selective_fields(self):
        self.g.feed('Ken: Jules likes blue and lives in Perth.')
        for phrase, colour, city in [
            ('Saskia does both.', 'blue', 'Perth'),
            ('Saskia does the former.', 'blue', 'Unknown'),
            ('Saskia does the latter.', 'Unknown', 'Perth'),
            ('Same city for Saskia.', 'Unknown', 'Perth'),
        ]:
            with self.subTest(phrase=phrase):
                g = self.g.copy()
                lines = g.feed('Mai: '+phrase)
                self.assertEqual(reports(lines), [('Mai', 'Saskia', r, v)
                    for r, v in [('likes', colour), ('lives', city)] if v!='Unknown'])
                self.assertEqual(g.ask(QUESTION)[0], colour)
                self.assertEqual(g.ask('Where does Saskia live?')[0], city)
        self.refused(self.g, 'Mai: Same job for Saskia.')

    def test_auxiliary_and_relative_clause_scope(self):
        for sentence, phrase, field, value in [
            ('Jules lives in Perth and is a baker.', 'So is Saskia.', 'works', 'baker'),
            ('Jules, who lives in Perth, helps Eoin.', 'So does Saskia.', 'helps', 'Eoin'),
        ]:
            with self.subTest(sentence=sentence):
                g = self.g.copy()
                g.feed('Ken: '+sentence)
                self.assertEqual(reports(g.feed('Mai: '+phrase)),
                                 [('Mai', 'Saskia', field, value)])
                self.assertEqual(g.ask('Where does Saskia live?')[0], 'Unknown')

    def test_passive_preserves_actor_and_one_value_per_source(self):
        # Within a single speaker's row the later target replaces the earlier one.
        g = self.g
        lines = g.feed('Ken: Jules is followed by Davi and so is Saskia.')
        self.assertEqual(reports(lines), [('Ken', 'Davi', 'follows', p)
                                          for p in ('Jules','Saskia')])
        self.assertEqual(g.ask('Who does Davi follow?')[0], 'Saskia')

    def test_conflict_uses_last_speaker_then_echo_belongs_to_new_speaker(self):
        g = self.g
        g.feed(CLAIM+'\nAna: Jules likes red.')
        self.assertEqual(g.copy().ask('What colour does Jules like?')[0], 'Conflict')
        line, = g.feed(ECHO)
        self.assertEqual((line['inherited'], line['fromTurn']), ('Ana: Jules likes red.', 1))
        self.assertEqual(reports([line]), [('Mai', 'Saskia', 'likes', 'red')])
        self.assertEqual(g.copy().ask(QUESTION)[0], 'red')
        g.feed('Mai: I take that back.')
        self.assertEqual(g.ask(QUESTION)[0], 'Unknown')
        self.assertEqual(g.ask('What colour does Jules like?')[0], 'Conflict')

    def test_correction_then_chained_reference(self):
        g = self.g
        g.feed(CLAIM+'\nKen: Actually, make that green.\n'+ECHO)
        line, = g.feed('Noor: So does Nina.')
        self.assertEqual((line['inherited'], line['fromTurn']), ('Mai: Saskia likes green.', 2))
        self.assertEqual(g.ask('What colour does Nina like?')[0], 'green')

    def test_one_social_interruption_only(self):
        g = self.g
        g.feed(CLAIM+'\nAna: Thanks.')
        self.assertEqual(g.gap, 1)
        self.assertEqual(reports(g.copy().feed(ECHO)), [('Mai', 'Saskia', 'likes', 'blue')])
        g.feed('Ana: Okay.')
        self.refused(g)

    def test_negative_tentative_question_and_incompatible_wording(self):
        self.refused(self.g.copy())
        self.assertFalse(reports(self.g.copy().feed('Ken: Maybe Jules likes blue and so does Saskia.')))
        self.g.feed(CLAIM)
        for phrase in ('Saskia does not.', 'So might Saskia.', 'Maybe Saskia does too.',
                       'So does Saskia?', 'So is Saskia.'):
            with self.subTest(phrase=phrase):
                g = self.g.copy()
                self.refused(g, 'Mai: '+phrase)
                self.assertEqual(g.ask(QUESTION)[0], 'Unknown')
                self.assertEqual(g.ask('What colour does Jules like?')[0], 'blue')

    def test_withdrawal_stops_reuse_even_if_another_source_remains(self):
        g = self.g
        g.feed(CLAIM+'\nAna: Jules likes red.')
        withdrawn, = g.feed('Ana: I take that back.')
        self.assertEqual(withdrawn['act'], 'withdraw')
        self.refused(g)
        self.assertEqual(g.ask('What colour does Jules like?')[0], 'blue')

    def test_explicit_context_clear_keeps_facts(self):
        g = self.g
        g.feed(CLAIM)
        g.clear_scope()
        self.refused(g)
        self.assertEqual(g.ask('What colour does Jules like?')[0], 'blue')

    def test_input_cell_controls_omitted_value(self):
        g = self.g
        g.feed(CLAIM)
        g.wait(6)
        for cell, expected in [(0,'green'), (15,'blue')]:
            with self.subTest(cell=cell):
                branch = g.copy()
                branch.edit('Jules','likes','Ken','green',[cell])
                line, = branch.feed(ECHO)
                self.assertEqual(line['inherited'], f'Ken: Jules likes {expected}.')
                self.assertEqual(branch.ask(QUESTION)[0], expected)
        self.assertEqual(g.ask('What colour does Jules like?')[0], 'blue')

    def test_erased_or_ambiguous_input_prevents_copy(self):
        self.g.feed(CLAIM)
        self.g.wait(6)
        damaged = self.g.copy()
        damaged.damage([0])
        self.assertTrue(damaged.frames)
        self.refused(damaged)
        self.g.edit('Jules','likes','Ken','green',[0],alpha=.5)
        self.refused(self.g)

    def test_all_cells_erased_after_routing(self):
        g = self.g
        g.feed(CLAIM+'\n'+ECHO)
        self.assertEqual(g.copy().ask(QUESTION)[0], 'blue')
        g.wait(7)
        g.damage(range(16))
        self.assertTrue(g.frames)
        self.assertIn('Saskia',g.people)
        self.assertEqual(g.ask(QUESTION)[0], 'Unknown')

    def test_copy_and_save_with_updates_in_flight(self):
        g = Session(Reader(3))
        g.feed('Ken: Jules and Zoë like blue.\nMai: Thanks.')
        branch = g.copy()
        self.assertIsNot(branch.frames[0], g.frames[0])
        self.assertIsNot(branch.group, g.group)
        branch.feed('Noor: They both live in Hobart.')
        self.assertEqual(g.copy().ask('Where does Jules live?')[0], 'Unknown')
        self.assertTrue(any(g.phase))
        with TemporaryDirectory() as tmp:
            path = Path(tmp)/'pending.npz'
            g.save(path)
            with np.load(path, allow_pickle=False) as saved:
                meta = json.loads(str(saved['meta']))
                self.assertNotIn('blue', json.dumps(meta))
            restored = Session.load(path)
        self.assertEqual(restored.net.seed, 3)
        for key in ('frames','group','turn','gap','policy','people','sources','ticks'):
            self.assertEqual(getattr(g,key), getattr(restored,key), key)
        self.assertEqual(json.dumps(g.phase),json.dumps(restored.phase))
        np.testing.assert_array_equal(g.bank, restored.bank)
        self.assertEqual(g.feed(ECHO),restored.feed(ECHO))
        self.assertEqual(restored.ask(QUESTION)[0], 'blue')

    def test_reusing_either_address_clears_scope(self):
        self.g.feed(CLAIM)
        for method,old in [('reuse','Jules'),('reuse_speaker','Ken')]:
            with self.subTest(method=method):
                g = self.g.copy()
                getattr(g,method)(old,'Nico')
                self.assertFalse(g.frames)
                self.assertFalse(g.group)
                self.refused(g)
                g.wait(128)
                self.assertFalse(g.bank.any())

    def test_capacity_rejects_single_report_without_allocating(self):
        full_people = Session(capacity=1)
        full_people.feed(CLAIM)
        full_sources = Session()
        for name in ('Ken','Ana','Jin','Ted','Ray','Hugo','Lina','Rosa'):
            full_sources.feed(name+': Jules likes blue.')
        for g, reason in [(full_people,'No free person slot.'),(full_sources,'No free source slot.')]:
            with self.subTest(reason=reason):
                before = g.copy()
                line, = g.feed(ECHO)
                self.assertEqual(line['error'], reason)
                for key in ('people','sources','phase','ticks','last'):
                    self.assertEqual(getattr(g,key),getattr(before,key),key)
                np.testing.assert_array_equal(g.bank,before.bank)

    def test_multi_recipient_capacity_is_checked_per_write(self):
        g = Session(capacity=2)
        g.feed(CLAIM)
        lines = g.feed('Mai: So do Saskia and Nina.')
        self.assertEqual(reports(lines), [('Mai','Saskia','likes','blue')])
        self.assertEqual(lines[-1]['error'], 'No free person slot.')
        self.assertNotIn('Nina',g.people)
        self.assertEqual(g.ask(QUESTION)[0], 'blue')


if __name__=='__main__':
    unittest.main()
