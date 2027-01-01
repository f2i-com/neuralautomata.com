"""Review one or two claims, clarify uncertainty and query an offline XDB timeline."""
import argparse
from pathlib import Path
import re

import torch

import xdb18
from chat import DEFAULT_NAMES, DEFAULT_SOURCES, SLOTS, Session, labels, load_chat
from lnca.tokens import SOURCE, VALUES
from reader17 import Reader17
from writer110 import Writer110, resolve

QUESTION = re.compile(
    r'^(?:who|whom|which|what|where|why|when|how|give|tell|find|name|show|look up|remind|please)\b',
    re.I,
)
CANCELLED = 'Report cancelled. No changes.'


def choose(prompt, message, options):
    answer = prompt(message).strip().casefold()
    if answer == '/quit':
        raise EOFError
    return answer if answer in options else None


class Session110(Session):
    """Use the previous file format and timeline without loading the previous writer."""

    def __init__(self, names=None, sources=None, xdb=None):
        self.path = Path(xdb) if xdb is not None else None
        saved = load_chat(self.path)
        self.registry = labels(names, DEFAULT_NAMES, SLOTS, saved and saved['registry'])
        self.sources = labels(sources, DEFAULT_SOURCES, SOURCE, saved and saved['sources'])
        if {n.casefold() for n in self.registry} & {v.casefold() for v in VALUES}:
            raise ValueError('Name matches a reserved value.')
        self.display = {v: k for k, v in [*self.registry.items(), *self.sources.items()]}
        self._clear()
        if saved:
            self._restore(xdb18.apply(saved['image'], []))
        self.writer = Writer110()
        self.planner = Reader17()

    def send(self, line, prompt=None):
        line = line.strip()
        if line.casefold() in ('yes', 'no', 'unsure', 'approve', 'skip', 'cancel', '/cancel'):
            return ['No pending review. No changes.']
        name, sep, text = line.partition(':')
        if sep and name.strip() not in self.sources:
            if '?' not in line:
                raise ValueError('Unregistered source.')
            sep = ''
        source = self.sources[name.strip()] if sep else 'S0'
        text = text.strip() if sep else line
        if not text:
            raise ValueError('Enter a report or question.')

        if '?' in text or QUESTION.match(text):
            if text.startswith('['):
                raise ValueError('Use an as-of phrase for questions. Brackets date a report.')
            result = next(self.planner.details([(text, self.registry)]))
            if result['rejected'] or not result['plan']:
                return ['Unsupported question. No memory lookup performed.']
            return self.query(result['plan'], result['year'])

        stamp = re.match(r'\[([0-9]{4})\]\s*', text)
        if not stamp and sep:
            stamp = re.match(r'(?:in|as of)\s+([0-9]{4}),\s*', text, re.I)
        prefix = stamp[0] if stamp else ''
        year = int(stamp[1]) if stamp else None
        body = text[len(prefix):]
        if re.search(r'[\[\]]|\b\d{4}\b', body):
            raise ValueError('Use one [YYYY] prefix to date a report.')
        report = self.writer.decode(body, self.registry, source, year)
        if (report['text'], report['source'], report['year']) != (body, source, year):
            raise ValueError('Report changed during decoding. No changes.')
        if report['reason'] or not report['claims']:
            return ['No changes. ' + report['reason']]
        return self._review(report, prefix, input if prompt is None else prompt)

    def _review(self, report, prefix, prompt):
        # Replies belong only to this call. Finish all questions before any approval.
        original = self.timeline
        source = report['source']
        context = f"{self.display[source]} · {report['year'] or 'undated'}"
        replies = [None] * len(report['claims'])
        messages = []
        for i, claim in enumerate(report['claims']):
            status = claim['status']
            if status == 'HOLD':
                messages.append(f"Claim {i+1} held. {claim['reason']}")
            elif status == 'ASK':
                reply = choose(prompt, f"{context} · Claim {i+1} · {claim['question']} "
                               '[yes/no/unsure/cancel] ', ('yes', 'no', 'unsure'))
                if reply is None:
                    return [CANCELLED]
                replies[i] = reply
                if reply != 'yes':
                    messages.append(f'Claim {i+1} skipped ({reply}).')

        pending, descriptions = [], []
        for i, row in enumerate(resolve(report, replies)):
            if not row['approved'] or not row['action']:
                continue
            op, actor, person, field, value = row['action']
            if actor != source or person not in self.registry.values():
                raise ValueError('Invalid source or person. No changes.')
            description = f'{context} · Claim {i+1} · {op} {self.display[person]} · {field}'
            if op == 'RETRACT':
                description += ' · clear this source’s field'
            else:
                description += ' → ' + self.display.get(value, value)
            row['text'] = prefix + row['text']
            row['spans'] = {k: [n + len(prefix) for n in pair] if pair else None
                            for k, pair in row['spans'].items()}
            answer = choose(prompt, f"{row['text']}\n{description}\n"
                            'Append this change? [approve/skip/cancel] ', ('approve', 'skip'))
            if answer is None:
                return [CANCELLED]
            if answer == 'skip':
                messages.append(f'Claim {i+1} skipped at review.')
                continue
            pending.append(row)
            descriptions.append(description)

        if not pending:
            return messages + ['No changes.']
        if self.timeline is not original:
            raise ValueError('Session changed during review. Start the report again.')
        # Apply to a private image, validate the complete readback and publish once.
        # Session._restore checks the on-disk wrapper again before replacing it.
        first = len(self.events) + 1
        self._restore(xdb18.apply(self.image, pending), save=True)
        return messages + [f'XDB #{i} · {d}' for i, d in enumerate(descriptions, first)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--names', nargs='+')
    parser.add_argument('--sources', nargs='+')
    parser.add_argument('--xdb', type=Path, metavar='FILE', help='Open or create a persistent chat.')
    args = parser.parse_args()
    torch.set_num_threads(2)
    try:
        session = Session110(args.names, args.sources, args.xdb)
    except (OSError, ValueError, RuntimeError) as exc:
        parser.error(str(exc))
    print('Language NCA 1.10 · people', *session.registry, '· sources', *session.sources)
    print('XDB ·', args.xdb or 'in memory', '·', len(session.events), 'events')
    print('Answer each question, then approve or skip each change. Cancel discards the report. /quit exits.')
    while True:
        try:
            line = input('> ').strip()
            if line == '/quit':
                break
            if line:
                print(*session.send(line), sep='\n')
        except (OSError, ValueError, RuntimeError) as exc:
            print('Check input.', exc)
        except (EOFError, KeyboardInterrupt):
            break


if __name__ == '__main__':
    main()
