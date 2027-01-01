"""Structural checks for the learned read policy, independent of fitted head choice."""
import unittest
from itertools import combinations, product
from unittest.mock import patch

import numpy as np
import torch

from lnca.cells import Grid
from net14 import Compare, OPS, pair_features
import policy14
import syntax13
import tasks14
import train14


class OrderingTests(unittest.TestCase):
    def test_all_four_operation_tournaments(self):
        ids = [3, 9, 12, 22]
        a, b = np.triu_indices(len(ids), 1)
        for votes in product((False, True), repeat=len(a)):
            # Count cycles directly, independent of the degree formula in rank.
            wins = np.zeros((4, 4), dtype=bool)
            wins[a, b] = votes
            wins[b, a] = ~np.array(votes)
            cyclic = sum(wins[i, j] == wins[j, k] == wins[k, i]
                         for i, j, k in combinations(range(4), 3))
            expected = sorted(range(4), key=lambda i: -int(wins[i].sum()))
            order, cycles = policy14.rank(ids, a, b, np.where(votes, .75, .25))
            self.assertEqual(cycles, cyclic)
            self.assertEqual(order, [ids[i] for i in expected])

    def test_cycle_ties_use_probability_then_position(self):
        a, b = np.triu_indices(3, 1)
        # One win each. The middle operation has the strongest total score.
        result = policy14.rank([4, 8, 15], a, b, np.array([.625, .25, .875]))
        self.assertEqual(result, ([8, 4, 15], 1))

    def test_rank_rejects_invalid_comparisons(self):
        a, b = np.triu_indices(2, 1)
        for values in ([], [.4, .6], [np.nan], [np.inf], [-np.inf], [-.01], [1.01]):
            with self.subTest(values=values), self.assertRaises(ValueError):
                policy14.rank([2, 11], a, b, np.array(values))

    def test_pairs_use_structure_and_boundaries_only(self):
        words = [('trusted', 'prefix'), ('one', 'open'), ('Rafi', 'start'),
                 ('helps', 'link'), ('THEN', ''), ('followed', 'prefix'),
                 ('person', 'open'), ('works', 'target')]
        ids, a, b, features = pair_features(words)
        self.assertEqual(ids, [0, 3, 5, 7])
        self.assertEqual(list(zip(a, b)), list(combinations(range(4), 2)))
        # Changing identity, relation and attribute words preserves the inputs.
        masked = [('then' if w == 'THEN' else 'word', role) for w, role in words]
        np.testing.assert_array_equal(features, pair_features(masked)[3])
        # Removing a separator affects only pairs that span it.
        masked[4] = ('word', '')
        changed = (features != pair_features(masked)[3]).any(axis=1)
        np.testing.assert_array_equal(changed, [ids[i] < 4 < ids[j] for i, j in zip(a, b)])
        # The second open slot affects only pairs that enclose it.
        masked = list(words)
        masked[6] = ('person', '')
        changed = (features != pair_features(masked)[3]).any(axis=1)
        np.testing.assert_array_equal(changed, [ids[i] < 6 < ids[j] for i, j in zip(a, b)])

    def test_homogeneous_nested_phrases_have_known_label_order(self):
        observed = set()
        for labels in tasks14.annotated(137, 100, 5):
            if any(w.casefold() in syntax13.BOUNDARIES for w, _, _ in labels[:-1]):
                continue
            links = [(r, s) for _, r, s in labels if r in ('link', 'prefix')]
            if len(links) < 2 or len({r for r, _ in links}) != 1:
                continue
            role = links[0][0]
            observed.add(role)
            # Passive clauses wrap existing phrases. Active verbs follow them.
            expected = list(range(len(links)))
            if role == 'prefix':
                expected.reverse()
            self.assertEqual([s for _, s in links], expected)
        self.assertEqual(observed, {'prefix', 'link'})

    def test_empty_and_singleton_have_no_comparisons(self):
        for words, expected in [([], []), ([('Rafi', 'start'), ('live', 'target')], [1])]:
            ids, a, b, features = pair_features(words)
            self.assertEqual(ids, expected)
            self.assertEqual(len(features), 0)
            self.assertEqual(policy14.rank(ids, a, b, np.empty(0)), (expected, 0))

    def test_annotations_supervise_every_pair_in_construction_order(self):
        cases = list(tasks14.annotated(137, 100, 5))
        expected = []
        observed = set()
        for labels in cases:
            ops = [(role, step) for _, role, step in labels if role in OPS]
            self.assertTrue(all((role in OPS) == (step is not None)
                                for _, role, step in labels))
            self.assertEqual(sorted(step for _, step in ops), list(range(len(ops))))
            self.assertEqual([s for r, s in ops if r == 'target'], [len(ops) - 1])
            observed.update(role for role, _ in ops)
            expected.extend(x < y for (_, x), (_, y) in combinations(ops, 2))
        self.assertEqual(observed, set(OPS))
        self.assertEqual(set(expected), {True, False})
        x, y, counts = train14.make_pairs(137, len(cases), 5)
        self.assertEqual(sum(counts.values()), len(cases))
        self.assertEqual(y.tolist(), expected)
        with torch.random.fork_rng(devices=[]), torch.inference_mode():
            for counts_enabled in (False, True):
                comparator = Compare(counts=counts_enabled)
                self.assertEqual(comparator(x).shape, y.shape)
                self.assertEqual(comparator(x[:0]).numel(), 0)


class PolicyTests(unittest.TestCase):
    registry = {'Rafi': 'P3', 'Orla': 'P4'}
    item = ('Where does the person helped by the one Rafi trusts live?', registry)

    @classmethod
    def setUpClass(cls):
        cls.addClassCleanup(torch.set_num_threads, torch.get_num_threads())
        torch.set_num_threads(2)
        # Keep the frozen lexical predictions. Inject both trainable heads below.
        with patch.object(policy14, 'load', return_value=None):
            cls.reader = policy14.Reader14(threshold=.5)

    def setUp(self):
        for module in (syntax13, policy14):
            for name in ('interpret', 'reorder'):
                self.enterContext(patch.object(module, name, create=True,
                                               side_effect=AssertionError('old traversal')))
        self.enterContext(patch.object(syntax13.Reader13, 'infer',
                                       side_effect=AssertionError('old inference')))
        self.reader.support = lambda x: torch.full((len(x),), 8.)
        self.reader.pair = lambda x: torch.full((len(x),), 8.)

    def compare(self, *scores):
        def logits(features):
            self.assertEqual(len(features), len(scores))
            return torch.tensor(scores, dtype=torch.float32)
        self.reader.pair = logits

    def test_only_pair_scores_change_the_order(self):
        # The operation tokens in text order are helped, trusts, live.
        self.compare(-8, 8, 8)
        with patch.object(Grid, '_read', side_effect=AssertionError('consulted facts')):
            original = next(self.reader.details([self.item]))
            self.compare(8, 8, 8)
            changed, tags = self.reader.infer([self.item])[0]
        self.assertEqual(original['plan'], ('P3', ['trusts', 'helps', 'city']))
        self.assertEqual(changed, ('P3', ['helps', 'trusts', 'city']))
        self.assertEqual([t['step'] for t in tags if t['step']], [1, 2, 3])
        self.assertEqual(len(original['comparisons']), 3)
        # Absence of evidence stops execution without changing the plan.
        grid = Grid()
        trace = grid.trace(*changed)
        self.assertEqual([(r['field'], r['value'], r['sources']) for r in trace],
                         [('helps', 'Unknown', [])])
        self.assertEqual(grid.nbytes, 0)

    def test_target_in_middle_is_not_repaired(self):
        self.compare(8, 8, -8)
        row = next(self.reader.details([self.item]))
        self.assertEqual([row['tags'][i]['emit'] for i in row['order']],
                         ['helps', 'city', 'trusts'])
        self.assertIsNone(row['candidate'])
        self.assertIsNone(row['plan'])
        self.assertFalse(any(t['step'] for t in row['tags']))

    def test_gate_veto_preserves_candidate_without_executing_it(self):
        self.reader.support = lambda x: torch.full((len(x),), -8.)
        row = next(self.reader.details([self.item]))
        self.assertTrue(row['rejected'])
        self.assertEqual(row['candidate'], ('P3', ['helps', 'trusts', 'city']))
        self.assertIsNone(row['plan'])
        self.assertFalse(any(t['step'] for t in row['tags']))

    def test_invalid_inputs_do_not_trigger_a_fallback(self):
        for item, limit in [(self.item, 2), ((self.item[0], {}), 6),
                            (('Who trusts Rafi and Orla?', self.registry), 6),
                            (('How old is Rafi?', self.registry), 6)]:
            with self.subTest(item=item, limit=limit):
                plan, tags = self.reader.infer([item], limit=limit)[0]
                self.assertIsNone(plan)
                self.assertFalse(any(t['step'] for t in tags))

    def test_batch_slices_include_zero_pair_rows(self):
        self.compare(8, -8, 8, 8)
        items = [('Where does the person Rafi trusts live?', self.registry),
                 ('Where does Rafi live?', self.registry), self.item]
        rows = list(self.reader.details(items))
        self.assertEqual([len(r['comparisons']) for r in rows], [1, 0, 3])
        self.assertEqual([r['plan'] for r in rows],
                         [('P3', ['trusts', 'city']), ('P3', ['city']),
                          ('P3', ['trusts', 'helps', 'city'])])

    def test_comparator_must_return_one_score_per_pair(self):
        for shape in [(0,), (2,), (4,), (3, 1)]:
            self.reader.pair = lambda x: torch.zeros(shape)
            with self.subTest(shape=shape), self.assertRaises(ValueError):
                self.reader.infer([self.item])

    def test_nan_is_not_a_valid_vote_or_gate_decision(self):
        for head in ('pair', 'support'):
            with self.subTest(head=head), patch.object(
                self.reader, head, lambda x: torch.full((len(x),), torch.nan)
            ), self.assertRaises(ValueError):
                self.reader.infer([self.item])
