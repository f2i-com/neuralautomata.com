"""Check review packet structure and pairing with disposable fixtures only."""
from json import JSONDecoder, loads
from tempfile import TemporaryDirectory
from unittest import TestCase
from pathlib import Path
from .blind import ACTIONS, METHODS, SIZES, compare, save, write_packet


def fixture(n):
    return [
        dict(id=str(i), action=ACTIONS[i % 4], passage='Text </script> 漢字', history='Hi',
             question=f'What about {i}?', template='Test reply',
             raw={size: 'Alternative' for size in SIZES})
        for i in range(n)
    ]


class PacketTests(TestCase):
    def test_independent_forms_and_pairing(self):
        with TemporaryDirectory() as tmp:
            out = Path(tmp)
            data = write_packet(fixture(120), out)
            self.assertEqual(data['actions'], {action: 25 for action in ACTIONS})
            key = loads((out / 'coordinator-key.json').read_bytes())
            self.assertEqual(len(key), 1000)
            files = []
            orders = []
            for i in (1, 2):
                html = (out / f'reviewer-{i}.html').read_text(encoding='utf8')
                self.assertNotIn('Text </script>', html)
                form = JSONDecoder().raw_decode(html.split('const form=', 1)[1])[0]
                trials = form['rows']
                self.assertEqual(len(trials), 500)
                ratings = {}
                order = []
                for trial in trials:
                    self.assertEqual(set(trial), {'code', 'passage', 'history', 'question', 'reply'})
                    code = trial['code']
                    self.assertEqual(key[code]['sheet'], form['sheet'])
                    order.append((key[code]['turn'], key[code]['method']))
                    ratings[code] = dict(support=i-1, clarity=3, natural=4)
                orders.append(order)
                path = out / f'fixture-{i}.json'
                save(path, dict(sheet=form['sheet'], ratings=ratings))
                files.append(path)
            self.assertNotEqual(orders[0], orders[1])
            self.assertEqual(set(orders[0]), set(orders[1]))
            report = compare(out, files)
            for method in METHODS:
                self.assertEqual(report[method]['paired'], 100)
                self.assertEqual(report[method]['support'], dict(mean=0.5, disagreements=100))
            with self.assertRaises(ValueError):
                compare(out, [files[0], files[0]])

    def test_incomplete_or_repeated_plans_rejected(self):
        with TemporaryDirectory() as tmp:
            short = fixture(99)
            with self.assertRaises(ValueError):
                write_packet(short, tmp)
            with self.assertRaises(ValueError):
                write_packet(short + [short[0]], tmp)
            rows = fixture(100)
            del rows[-1]['raw'][SIZES[0]]
            with self.assertRaises(ValueError):
                write_packet(rows, tmp)
