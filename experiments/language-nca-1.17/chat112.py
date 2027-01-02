"""Route ordinary conversation while keeping pending facts out of XDB until review."""
import argparse
from dataclasses import dataclass
from pathlib import Path
import re

import torch

from chat import DEFAULT_NAMES
from chat110 import Session110
from writer110 import description
from routing.model import Conversation


HELP = """Enter a message per line. The first speaker is the default. Example
  Alice lives in Sydney.
  Alice likes red.
  Thanks for waiting.
  I am unsure about Alice's colour.
  /review
Use a speaker prefix to switch for one turn, e.g. Jin: Alice likes blue.
Use [2018] on the first statement to date a draft. Questions read only saved facts.
Use /pending to see drafts, /review to check a draft and /cancel to discard it.
Use the speaker prefix on commands too, e.g. Jin: /review. Use /quit to exit."""

# A question mark or an obvious request must stay read-only even on a model error.
READ_ONLY = re.compile(
    r'^(?:(?:as of|in|by)\s+[0-9]{4},?\s+)?(?:who|whom|whose|where|which|when|what|why|how|is|are|was|were|do|does|did|'
    r'can|could|would|will|has|have|had|should|tell me|show me|remind me|look up|find|'
    r'give me|name the|please (?:tell|show|find|look|give|name|remind))\b', re.I)


@dataclass(frozen=True)
class Draft:
    year: int | None
    turns: tuple
    preview: tuple


def signature(report):
    return tuple((tuple(c['candidate'] or ()), c['status'], c['question']) for c in report['claims'])


class Session112(Session110):
    """One independent draft per speaker. Only /review can request approval."""

    def __init__(self, names=None, sources=None, xdb=None):
        if names is None and (xdb is None or not Path(xdb).exists()):
            names = [*DEFAULT_NAMES, 'Ada', 'Bea']
        super().__init__(names, sources, xdb)
        self.router = Conversation(initial=self.writer)
        self.pending = {}
        self.reviewing = set()

    def reset(self):
        super().reset()
        self.pending.clear()

    def _read(self, text):
        self.last_plan = None
        self.last_trace = []
        question = text if '?' in text else text.rstrip('.') + '?'
        result = next(self.planner.details([(question, self.registry)]))
        if result['rejected'] or not result['plan']:
            return ['Unsupported question. No memory lookup performed.']
        return self.query(result['plan'], result['year'])

    def _decode(self, source, turns, year):
        d = self.router.decode(list(turns), self.registry, source, year)
        if (d['text'], d['source'], d['year']) != ('\n'.join(turns), source, year):
            raise ValueError('Conversation changed during decoding. No changes.')
        if len(d['routes']) != len(turns):
            raise ValueError('Missing turn decisions. No changes.')
        return d

    def _commit_draft(self, source, draft, prompt):
        if not draft:
            return ['No draft for this speaker.']
        if source in self.reviewing:
            raise ValueError('Review already in progress.')
        report = self._decode(source, draft.turns, draft.year)
        if report['reason'] or not report['claims'] or signature(report) != draft.preview:
            raise ValueError('Proposals changed. Cancel the draft and check the conversation.')

        def checked(message):
            answer = prompt(message)
            if self.pending.get(source) is not draft:
                raise ValueError('Pending turns changed during review. No changes.')
            return answer

        self.reviewing.add(source)
        try:
            prefix = f'[{draft.year}] ' if draft.year else ''
            return self._review(report, prefix, checked)
        finally:
            self.reviewing.remove(source)
            if self.pending.get(source) is draft:
                del self.pending[source]

    def send(self, line, prompt=None):
        line = line.strip()
        if not line or len(line.splitlines()) != 1:
            raise ValueError('Enter one message per line.')
        name, sep, body = line.partition(':')
        if sep and name.strip() not in self.sources:
            raise ValueError('Unregistered source.')
        source = self.sources[name.strip()] if sep else 'S0'
        text = body.strip() if sep else line
        if not text or ':' in text:
            raise ValueError('Give one speaker and one message.')
        speaker = self.display[source]
        draft = self.pending.get(source)

        if text == '/help':
            return [HELP]
        if text == '/pending':
            return [f'{self.display[s]} · {d.year or "undated"} · {len(d.preview)} pending'
                    + ''.join(f'\n  {j}. {turn}' for j, turn in enumerate(d.turns, 1))
                    for s, d in self.pending.items() if not sep or source == s] or ['No pending turns.']
        if text == '/cancel':
            self.pending.pop(source, None)
            return [f'{speaker} · draft discarded. No changes.']
        if text == '/review':
            return self._commit_draft(source, draft, input if prompt is None else prompt)
        if text.startswith('/'):
            raise ValueError('Unknown command. Use /help.')
        if text.casefold() in ('approve', 'skip', 'yes', 'no', 'unsure', 'cancel'):
            return ['Replies only apply at a review prompt. No changes.']

        year = draft.year if draft else None
        stamp = re.match(r'^\[([1-9][0-9]{3})\]\s*', text)
        if stamp:
            year = int(stamp[1])
            text = text[stamp.end():]
            if draft and draft.year != year:
                raise ValueError('Use the same year throughout a draft.')
        if not text or text.startswith('/') or re.search(r'[\[\]]', text):
            raise ValueError('Give one [YYYY] before the initial fact.')
        earlier = draft.turns if draft else ()
        turns = (*earlier, text)
        # Even a full draft must leave the read-only question path available.
        report = self._decode(source, turns if len(turns) <= 12 else (text,), year)
        route = report['routes'][-1]
        kind = route['kind']
        if '?' in text or kind == 'QUESTION' or (kind != 'FOLLOWUP' and READ_ONLY.match(text)):
            if stamp:
                raise ValueError('Use an as-of phrase for dated questions.')
            return self._read(text)
        if len(turns) > 12:
            raise ValueError('Twelve turns reached. Review or cancel this draft.')
        if re.search(r'\b(?:[0-9]{4}|retract)\b', text, re.I):
            raise ValueError('Date a draft with [YYYY]. Separate retractions are unsupported.')
        if route['reason']:
            return [f"{speaker} · {kind} · message excluded. {route['reason']}"]
        if draft is None and kind != 'FACT':
            return [f'{speaker} · {kind} · no pending facts. No changes.']
        if report['reason'] or not report['claims']:
            return [f'{speaker} · {kind} · message excluded. ' + (report['reason'] or route['reason'])]
        if len(report['claims']) > 6:
            raise ValueError('Six facts reached. Review or cancel this draft.')
        preview = signature(report)
        self.pending[source] = Draft(year, turns, preview)
        self.last_decision = report
        result = [f'{speaker} · {kind} · turn {len(turns)} · pending only']
        for i, claim in enumerate(report['claims'], 1):
            op = claim['candidate']
            fact = description(op, self.registry) if op else claim['reason']
            result.append(f"{i}. {claim['status']} · {fact}")
        return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--names', nargs='+')
    parser.add_argument('--sources', nargs='+')
    parser.add_argument('--xdb', type=Path, metavar='FILE', help='Open or create a persistent chat.')
    args = parser.parse_args()
    torch.set_num_threads(2)
    try:
        session = Session112(args.names, args.sources, args.xdb)
    except (OSError, ValueError, RuntimeError) as exc:
        parser.error(str(exc))
    print('Language NCA 1.12 · people', *session.registry, '· sources', *session.sources)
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
