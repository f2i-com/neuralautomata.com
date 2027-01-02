"""Buffer separate turns per speaker, then clarify a later message before a reviewed update."""
import argparse
from dataclasses import dataclass
from pathlib import Path
import re

import torch

from chat110 import QUESTION, Session110
from train110 import TOKEN, encode
from writer111 import INVALID, REASONS, Writer111


@dataclass(frozen=True)
class Buffer:
    year: int | None
    turns: tuple = ()
    actions: tuple = ()

    @property
    def facts(self):
        return len(self.actions)


HELP = """Use a registered speaker on every turn. Example
  Mia: /begin [2018]
  Mia: Alice lives in Sydney.
  Mia: Dana works as an artist.
  Mia: /later The city is right, but I am not sure about the job.
Answer each clarification. Then approve or skip each change. Cancel discards the review.
Use /pending to see unsaved turns or Mia: /cancel to discard one conversation.
Ask a question with ? to read saved facts. /help repeats this guide. /quit exits."""


class Session111(Session110):
    """Only /later can lead to a review. No pending text is saved between sessions."""

    def __init__(self, names=None, sources=None, xdb=None):
        super().__init__(names, sources, xdb)
        self.later = Writer111(initial=self.writer)
        self.pending = {}
        self.reviewing = set()

    def reset(self):
        super().reset()
        self.pending.clear()

    def send(self, line, prompt=None):
        line = line.strip()
        if not line or len(line.splitlines()) != 1:
            raise ValueError('Enter one turn per line.')
        if line == '/help':
            return [HELP]
        if line == '/pending':
            return [f'{self.display[s]} · {b.year or "undated"} · {b.facts} pending'
                    + ''.join(f'\n  {i}. {t}' for i, t in enumerate(b.turns, 1))
                    for s, b in self.pending.items()] or ['No pending turns.']

        name, sep, rest = line.partition(':')
        text = (rest if sep else line).strip()
        if sep and name.strip() not in self.sources:
            raise ValueError('Unregistered source.')
        if not text or ':' in text:
            raise ValueError('Give one source and one complete turn.')
        if not text.startswith('/') and ('?' in text or QUESTION.match(text)):
            return super().send(text, prompt)
        if not sep:
            raise ValueError('Give the speaker on every turn, e.g. Mia: /begin [2018].')
        source = self.sources[name.strip()]
        buf = self.pending.get(source)
        if text == '/cancel':
            self.pending.pop(source, None)
            return [f'{name} · discarded pending turns. No changes.']
        start = re.fullmatch(r'/begin(?:\s+\[([1-9][0-9]{3})\])?', text)
        if start:
            if buf is not None:
                raise ValueError('Review or cancel this speaker’s previous turns first.')
            self.pending[source] = Buffer(int(start[1]) if start[1] else None)
            return [f'{name} · collecting turns. Enter one fact per line with the speaker.']
        if buf is None:
            raise ValueError(f'No pending turns. Start with {name}: /begin [2018].')
        if re.search(r'[\[\]?]|\b(?:[0-9]{4}|retract)\b', text, re.I):
            raise ValueError('Separate questions and retractions. Give the year only with /begin.')
        if text.startswith('/later '):
            if source in self.reviewing:
                raise ValueError('Review already in progress.')
            if buf.facts < 2:
                raise ValueError('Enter at least two facts before /later.')
            return self._later(source, buf, text[7:].strip(), input if prompt is None else prompt)
        if text.startswith('/'):
            raise ValueError('Unknown command. Use /help.')
        if len(buf.turns) >= 12:
            raise ValueError('Twelve turns reached. Use /later or /cancel.')
        tokens = TOKEN.findall(text)
        if not tokens or len(text) > 180 or len(tokens) > 48 or any(len(t) > 40 for t in tokens):
            raise ValueError(REASONS['bounds'])
        if re.search(INVALID, text, re.I):
            raise ValueError(REASONS['unsafe'])
        if text.casefold() in ('approve', 'skip', 'yes', 'no', 'unsure', 'cancel'):
            raise ValueError('Replies are accepted only during review.')
        args, _ = encode(tokens, self.registry)
        if len(args) not in (0, 2):
            raise ValueError('Use one fact per turn or chatter without registered names or values.')
        actions = buf.actions
        if args:
            if buf.facts >= 6:
                raise ValueError('Six facts reached. Use /later or /cancel.')
            fact = self.writer.decode(text, self.registry, source, buf.year)
            if fact['reason'] or len(fact['claims']) != 1 or fact['claims'][0]['status'] != 'REVIEW':
                raise ValueError('Give one clear fact and use /later for uncertainty.')
            op = tuple(fact['claims'][0]['candidate'])
            if any(a[1:4] == op[1:4] for a in actions):
                raise ValueError(REASONS['duplicate'])
            actions = (*actions, op)
        updated = Buffer(buf.year, (*buf.turns, text), actions)
        if 12 - len(updated.turns) + updated.facts < 2:
            raise ValueError('Leave room for at least two facts.')
        self.pending[source] = updated
        return [f'{name} · queued turn {len(updated.turns)} · facts pending {updated.facts}. No changes.']

    def _later(self, source, buf, followup, prompt):
        report = self.later.decode(list(buf.turns), followup, self.registry, source, buf.year)
        expected = '\n'.join((*buf.turns, followup))
        if (report['source'], report['year'], report['text']) != (source, buf.year, expected):
            raise ValueError('Evidence changed during decoding. No changes.')
        if report['reason'] or not report['claims']:
            return ['No changes. ' + report['reason']]
        if tuple(tuple(c['candidate']) for c in report['claims']) != buf.actions:
            raise ValueError('Proposed facts changed. Review the pending turns.')

        def checked(message):
            answer = prompt(message)
            if self.pending.get(source) is not buf:
                raise ValueError('Pending turns changed during review. No changes.')
            return answer

        self.reviewing.add(source)
        try:
            prefix = f'[{buf.year}] ' if buf.year else ''
            return self._review(report, prefix, checked)
        finally:
            self.reviewing.remove(source)
            if self.pending.get(source) is buf:
                del self.pending[source]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--names', nargs='+')
    parser.add_argument('--sources', nargs='+')
    parser.add_argument('--xdb', type=Path, metavar='FILE', help='Open or create a persistent chat.')
    args = parser.parse_args()
    torch.set_num_threads(2)
    try:
        session = Session111(args.names, args.sources, args.xdb)
    except (OSError, ValueError, RuntimeError) as exc:
        parser.error(str(exc))
    print('Language NCA 1.11 · people', *session.registry, '· sources', *session.sources)
    print('XDB ·', args.xdb or 'in memory', '·', len(session.events), 'events')
    print(HELP)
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
