"""Review quoted corrections and questions followed by corrections in a local XDB chat."""
import argparse
from pathlib import Path
import re

import torch

from chat112 import Draft, READ_ONLY
from chat113 import Session113, signature
from revision.writer import Writer115
from review115 import reviewed

HELP = """Use one message per line. With the default names, try
  Mia: [2012] Alice lives in Perth.
  Mia: /review
  Mia: Jin said, "Replace Perth with Sydney."
  Mia: [2018] Did I say Perth? Sorry, I meant Sydney.
  Mia: /review
  As of 2017, where does Alice live?
  Where does Alice live?
Check the speaker and both values before typing approve. A saved check never writes.
Use /pending to inspect drafts, /cancel to discard one and /quit to exit.
Use Jin: /review for Jin’s draft. A colon inside the message is part of the evidence."""

# A single word followed by a colon could be a misspelled speaker. An explicit
# source prefix always disambiguates the rest of the line.
INTRO = {'correction', 'edit', 'update', 'change', 'fix', 'note', 'example', 'quote',
         'question', 'clarification', 'actually', 'sorry', 'oops'}


class Session115(Session113):
    """Reuse the speaker-specific draft, approval, file and sequence checks."""

    def __init__(self, names=None, sources=None, xdb=None):
        super().__init__(names, sources, xdb)
        self.router = Writer115(initial=self.writer)

    def _decode(self, source, turns, year):
        report = self.router.decode(list(turns), self.registry, source, year, events=self.events)
        if (report['text'], report['source'], report['year']) != ('\n'.join(turns), source, year):
            raise ValueError('Conversation changed during decoding. No changes.')
        if len(report['routes']) != len(turns):
            raise ValueError('Missing turn decisions. No changes.')
        # Run the 1.15 checks on the original evidence before draft and at review.
        return reviewed(report, self.registry)

    def _speaker(self, line):
        first, sep, rest = line.partition(':')
        first = first.strip()
        if sep and first in self.sources:
            return self.sources[first], rest.strip()
        if sep and first.isalnum() and first.casefold() not in INTRO:
            raise ValueError('Unknown speaker. Prefix the message with a registered source.')
        return 'S0', line

    def send(self, line, prompt=None):
        line = line.strip()
        if not line or len(line.splitlines()) != 1:
            raise ValueError('Enter one message per line.')
        source, text = self._speaker(line)
        if not text or text.startswith(':'):
            raise ValueError('Give one speaker and one message.')
        if text == '/help':
            return [HELP]
        if text.startswith('/') or text.casefold() in ('approve', 'skip', 'yes', 'no', 'unsure', 'cancel'):
            return super().send(line, prompt)

        speaker = self.display[source]
        draft = self.pending.get(source)
        year = draft.year if draft else None
        stamp = re.match(r'^\[([1-9][0-9]{3})\]\s*', text)
        if stamp:
            year = int(stamp[1])
            text = text[stamp.end():]
            if draft and draft.year != year:
                raise ValueError('Use the same year throughout a draft.')
        if not text or text.startswith('/') or re.search(r'[\[\]]', text):
            raise ValueError('Give one [YYYY] before the initial fact.')

        turns = (draft.turns if draft else ()) + (text,)
        # Even at the draft limit, an ordinary question can read approved memory.
        report = self._decode(source, turns if len(turns) <= 12 else (text,), year)
        route = report['routes'][-1]
        kind = route['kind']
        interpretation = route.get('interpretation') or {}
        intent = interpretation.get('intent')
        if intent == 'reported':
            return [f'{speaker} · Reported speech. No changes.']

        # A question mark only admits an edit when the writer linked a real
        # correction on this last turn. Earlier pending claims never qualify it.
        correction = (kind == 'CORRECTION' and intent in ('edit', 'tentative')
                      and any(c['mode'] == 'correction' and c['turn'] == len(turns) - 1
                              for c in report['claims']))
        direction = route.get('direction') or {}
        if direction.get('decision') == 'keep' and direction['to'] == direction['saved']:
            return [f"{speaker} · {direction['to']} is already on file. No change needed."]
        if intent == 'unclear' or (intent in ('edit', 'tentative') and not correction):
            reason = report['reason'] or route['reason'] or 'Restate the person, field and intended value.'
            return [f'{speaker} · No changes. {reason}']
        looks_like_question = '?' in text or (kind != 'FOLLOWUP' and READ_ONLY.match(text))
        if intent == 'question' or kind == 'QUESTION' or (looks_like_question and not correction):
            if stamp:
                raise ValueError('Use an as-of phrase for dated questions.')
            return self._read(text)

        if len(turns) > 12:
            raise ValueError('Twelve turns reached. Review or cancel this draft.')
        if re.search(r'\b(?:[0-9]{4}|retract)\b', text, re.I):
            raise ValueError('Date a draft with [YYYY]. Separate retractions are unsupported.')
        if route['reason'] or report['reason'] or not report['claims']:
            reason = route['reason'] or report['reason'] or 'No pending facts.'
            return [f'{speaker} · {kind} · message excluded. {reason}']
        if len(report['claims']) > 6:
            raise ValueError('Six facts reached. Review or cancel this draft.')

        proposals = [self._proposal(source, c) for c in report['claims']]
        self.pending[source] = Draft(year, turns, signature(report))
        self.last_decision = report
        result = [f'{speaker} · {year or "undated"} · {kind} · turn {len(turns)} · pending only']
        for i, (claim, proposal) in enumerate(zip(report['claims'], proposals), 1):
            result.append(f"{i}. {claim['status']} · {proposal}")
        return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--names', nargs='+')
    parser.add_argument('--sources', nargs='+')
    parser.add_argument('--xdb', type=Path, metavar='FILE', help='Open or create a persistent chat.')
    args = parser.parse_args()
    torch.set_num_threads(2)
    try:
        session = Session115(args.names, args.sources, args.xdb)
    except (OSError, ValueError, RuntimeError) as exc:
        parser.error(str(exc))
    print('Language NCA 1.15 · people', *session.registry, '· sources', *session.sources)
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
