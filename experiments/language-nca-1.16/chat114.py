"""Review abbreviated corrections and follow-ups in a local XDB conversation."""
import argparse
from pathlib import Path

import torch

from chat113 import HELP as OLD_HELP, Session113
from writer114 import Writer114
from review114 import guard

HELP = """Use one message per line. With the default names, try
  Mia: [2012] Alice lives in Perth.
  Mia: /review
  Mia: [2018] Sydney, not Perth.
  Mia: /review
  As of 2017, where does Alice live?
  Where does Alice live?
Check each proposed change before typing approve. A check of a saved fact never writes.
Use one speaker per draft. The first speaker is the default. Try Jin: /review for Jin.
Use /pending to inspect drafts, /cancel to discard one and /quit to exit."""


class Session114(Session113):
    """Keep the earlier review guard, draft checks and append-only XDB workflow."""

    def __init__(self, names=None, sources=None, xdb=None):
        super().__init__(names, sources, xdb)
        self.router = Writer114(initial=self.writer)

    def _decode(self, source, turns, year):
        report = guard(super()._decode(source, turns, year))
        last = report['routes'][-1]
        direction = last.get('direction')
        if direction and direction['decision'] == 'keep' and direction['to'] == direction['saved']:
            last['reason'] = f"{direction['to']} is already on file. No change needed."
        return report

    def send(self, line, prompt=None):
        result = super().send(line, prompt)
        return [HELP] if result == [OLD_HELP] else result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--names', nargs='+')
    parser.add_argument('--sources', nargs='+')
    parser.add_argument('--xdb', type=Path, metavar='FILE', help='Open or create a persistent chat.')
    args = parser.parse_args()
    torch.set_num_threads(2)
    try:
        session = Session114(args.names, args.sources, args.xdb)
    except (OSError, ValueError, RuntimeError) as exc:
        parser.error(str(exc))
    print('Language NCA 1.14 · people', *session.registry, '· sources', *session.sources)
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
