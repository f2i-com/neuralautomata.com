"""Review new facts, doubts and corrections against a speaker's saved XDB history."""
import argparse
from pathlib import Path
import re

import torch

import xdb18
from chat import DEFAULT_NAMES, load_chat
from chat110 import CANCELLED, Session110, choose
from chat112 import Draft, READ_ONLY
from writer110 import description
from writer113 import Writer113, resolve
from review113 import checked


HELP = """Enter one message per line. The first speaker is the default. For example
  [2012] Alice lives in Perth.
  /review
  [2018] Correction, Alice lives in Sydney, not Perth.
  /review
  As of 2017, where does Alice live?
  Where does Alice live?
Use /review after a draft. Answer questions first, then approve or skip each change.
A check of a saved fact never changes it. Give a correction to replace a value.
Use a speaker prefix for one line, e.g. Jin: Alice likes blue. or Jin: /review
Use /pending to inspect drafts, /cancel to discard one and /quit to exit."""


def signature(report):
    """Freeze both the proposal and the saved event it refers to."""
    result = []
    for claim in report['claims']:
        old = claim['previous']
        prior = (old['seq'], old['year'], tuple(old['action'])) if old else None
        result.append((claim['mode'], prior, tuple(claim['candidate'] or ()),
                       claim['status'], claim['question']))
    return tuple(result)


class Session113(Session110):
    """Keep each speaker's draft private to that speaker's review."""

    def __init__(self, names=None, sources=None, xdb=None):
        if names is None and (xdb is None or not Path(xdb).exists()):
            names = [*DEFAULT_NAMES, 'Ada', 'Bea']
        super().__init__(names, sources, xdb)
        self.router = Writer113(initial=self.writer)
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
        report = self.router.decode(list(turns), self.registry, source, year, events=self.events)
        if (report['text'], report['source'], report['year']) != ('\n'.join(turns), source, year):
            raise ValueError('Conversation changed during decoding. No changes.')
        if len(report['routes']) != len(turns):
            raise ValueError('Missing turn decisions. No changes.')
        return checked(report,self.registry)

    def _proposal(self, source, claim):
        """Show the actual address and old value, including for a short correction."""
        action = claim['candidate']
        mode, old = claim['mode'], claim['previous']
        if mode == 'new' and old is None:
            return description(action, self.registry) if action else claim['reason']
        if not old or mode not in ('check', 'correction'):
            raise ValueError('Invalid saved reference. No changes.')
        seq = old['seq']
        if type(seq) is not int or not 1 <= seq <= len(self.events):
            raise ValueError('Missing saved event. No changes.')
        event = self.events[seq - 1]
        op, actor, person, field, value = old['action']
        if (op != 'WRITE' or actor != source or event['seq'] != seq
                or event['year'] != old['year'] or event['action'] != old['action']):
            raise ValueError('Saved fact changed. No changes.')
        saved = f"XDB #{seq} · {old['year'] or 'undated'}"
        if mode == 'check':
            return f'Check only · {saved} · {description(old["action"], self.registry)}'
        if not action or action[:4] != old['action'][:4] or value == action[4]:
            raise ValueError('Correction does not match the saved field. No changes.')
        before, after = (self.display.get(v, v) for v in (value, action[4]))
        return f'Correct {saved} · {self.display[person]} · {field} · {before} → {after}'

    def _check_file(self):
        if self.path is not None:
            previous = self._wrapper(self.image) if self.image is not None else None
            if load_chat(self.path) != previous:
                raise ValueError('Chat file changed. Reopen it before reviewing.')

    def _commit_draft(self, source, draft, prompt):
        if not draft:
            return ['No draft for this speaker.']
        if source in self.reviewing:
            raise ValueError('Review already in progress.')
        self._check_file()
        report = self._decode(source, draft.turns, draft.year)
        if report['reason'] or not report['claims'] or signature(report) != draft.preview:
            raise ValueError('Proposals changed. Cancel the draft and check the conversation.')
        original = self.timeline

        def checked(message):
            answer = prompt(message)
            if self.pending.get(source) is not draft:
                raise ValueError('Pending turns changed during review. No changes.')
            if self.timeline is not original:
                raise ValueError('Session changed during review. No changes.')
            return answer

        self.reviewing.add(source)
        try:
            prefix = f'[{draft.year}] ' if draft.year else ''
            return self._review(report, prefix, checked)
        finally:
            self.reviewing.remove(source)
            if self.pending.get(source) is draft:
                del self.pending[source]

    def _review(self, report, prefix, prompt):
        source = report['source']
        context = f"{self.display[source]} · {report['year'] or 'undated'}"
        claims = report['claims']
        proposals = [self._proposal(source, c) for c in claims]
        replies = [None] * len(claims)
        messages = []
        for i, claim in enumerate(claims):
            label = f'Claim {i+1}'
            if claim['status'] == 'HOLD':
                messages.append(f"{label} held. {claim['reason']}")
            elif claim['status'] == 'ASK':
                reply = choose(prompt, f"{context} · {label} · {proposals[i]}\n{claim['question']} "
                               '[yes/no/unsure/cancel] ', ('yes', 'no', 'unsure'))
                if reply is None:
                    return [CANCELLED]
                replies[i] = reply
                if claim['mode'] == 'check':
                    note = ' Enter an explicit correction with the new value.' if reply == 'no' else ''
                    messages.append(f'{label} checked ({reply}). Saved fact unchanged.' + note)
                elif reply != 'yes':
                    messages.append(f'{label} skipped ({reply}).')

        # A confirmation can make a proposal eligible. Only approve can commit it.
        pending, descriptions = [], []
        rows = resolve(report, replies)
        for i, (claim, row) in enumerate(zip(claims, rows, strict=True)):
            if claim['mode'] == 'check' or claim['status'] not in ('ASK', 'REVIEW'):
                continue
            if claim['status'] == 'ASK' and replies[i] != 'yes':
                continue
            if row['approved'] is not True or not row['action']:
                continue
            op, actor, person, field, value = row['action']
            if (op != 'WRITE' or actor != source or person not in self.registry.values()
                    or row['action'] != claim['candidate'] or row['year'] != report['year']):
                raise ValueError('Invalid proposed action. No changes.')
            change = proposals[i] if claim['mode'] == 'correction' else (
                f'WRITE {self.display[person]} · {field} → {self.display.get(value, value)}')
            summary = f'{context} · Claim {i+1} · {change}'
            row['text'] = prefix + row['text']
            row['spans'] = {key: [n + len(prefix) for n in pair] if pair else None
                            for key, pair in row['spans'].items()}
            answer = choose(prompt, f"{row['text']}\n{summary}\n"
                            'Append this change? [approve/skip/cancel] ', ('approve', 'skip'))
            if answer is None:
                return [CANCELLED]
            if answer == 'skip':
                messages.append(f'Claim {i+1} skipped at review.')
                continue
            pending.append(row)
            descriptions.append(summary)

        self._check_file()
        if not pending:
            return messages + ['No changes.']
        first = len(self.events) + 1
        # The inherited restore validates readback and checks the wrapper once more.
        self._restore(xdb18.apply(self.image, pending), save=True)
        return messages + [f'XDB #{i} · {d}' for i, d in enumerate(descriptions, first)]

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
        if draft is None and kind not in ('FACT', 'FOLLOWUP', 'CORRECTION'):
            return [f'{speaker} · {kind} · no pending facts. No changes.']
        if report['reason'] or not report['claims']:
            return [f'{speaker} · {kind} · message excluded. ' + (report['reason'] or route['reason'])]
        if len(report['claims']) > 6:
            raise ValueError('Six facts reached. Review or cancel this draft.')
        proposals = [self._proposal(source, c) for c in report['claims']]
        preview = signature(report)
        self.pending[source] = Draft(year, turns, preview)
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
        session = Session113(args.names, args.sources, args.xdb)
    except (OSError, ValueError, RuntimeError) as exc:
        parser.error(str(exc))
    print('Language NCA 1.13 · people', *session.registry, '· sources', *session.sources)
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
