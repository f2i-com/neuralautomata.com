"""Exercise person and source replacement on live, delayed and restored 1.7 grids."""
import csv
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from dialogue import Session, prior, normalize

PEOPLE = 'Will Bill Uma Kai Lani Noor Maël Zoë Wren Jin Maya Diego Émile Anya Leo Rina'.split()
SOURCES = 'Will Bill Mika Ava Noor Eli Ray Jin'.split()
OUTPUT = Path(__file__).resolve().parent/'results'/'identity.csv'


def report(g, text):
    line = g.tell(text)
    assert not line['error'] and line['act']=='report', line


def fixture(net, slot):
    # Rotate Will through all 16 addresses. The two registries deliberately overlap.
    g = Session(net)
    order = PEOPLE[-slot:]+PEOPLE[:-slot]
    for name in order:
        report(g, f'Will: {name} is a pilot.')
    for source in SOURCES:
        for claim in ['Will likes red', 'Will lives in Perth', 'Will is a teacher',
                      'Will trusts Bill', 'Will helps Bill', 'Will follows Bill',
                      'Bill trusts Will', 'Bill helps Will', 'Bill follows Will']:
            report(g, f'{source}: {claim}.')
    g.wait(6)
    assert g.sources==SOURCES and g.people==order
    # Every cell has all six outgoing fields and all three incoming references
    # to this person from all eight sources. A partial fixture must fail.
    assert g.bank[:,slot].sum(-1).min()>.99
    assert g.bank[:,order.index('Bill'),3:,:,12+slot].min()>.99
    return g


def routing(g):
    return [tuple(m) if m else None for m in g.phase]


def same_state(a,b):
    assert np.array_equal(a.bank,b.bank)
    assert routing(a)==routing(b)
    for field in ['people','sources','ticks','last','links','pair','topic','pending',
                  'recent_question','exchange','context','clamp']:
        assert getattr(a,field)==getattr(b,field),field


def replace_person(g,slot,path):
    # Mix a self-reference, an unrelated write, a pronoun, a reference to Will
    # and a question in one six-tick routing window.
    report(g, 'Ava: Will helps Will.')
    report(g, 'Will: Kai likes blue.')
    report(g, 'Noor: Bill trusts Will.')
    report(g, 'Eli: Will lives in Sydney.')
    report(g, 'Ray: He follows Bill.')
    assert g.tell('Who follows Will?')['act']=='ask'
    assert g.links.get('will')=='he' and g.pair==('Will','Bill')
    assert g.pending==g.recent_question==('Will','follows',True)
    expected = g.copy()
    expected.wait(6)
    expected.phase = [None]*7
    expected.bank[:,slot] = 0
    expected.bank[...,12+slot] = 0
    expected.people[slot] = 'Milo'
    expected.topic,expected.pair = '',()
    expected.pending = expected.recent_question = None
    del expected.links['will']
    expected.last = {k:v for k,v in expected.last.items() if v[0]!='Will'}
    g.save(path)
    resumed = Session.load(path)
    for session in (g,resumed):
        session.reuse('Will','Milo')
    return expected,resumed


def replace_speaker(g,slot,path):
    src,other = SOURCES[slot],SOURCES[(slot+1)%8]
    report(g, f'{src}: Bill likes gold.')
    g.wait(6)
    report(g, f'{src}: Bill likes red.')
    assert g.tell(f'{src}: I take that back.')['act']=='withdraw'
    report(g, f'{other}: Kai likes blue.')
    report(g, f'{src}: Will follows Kai.')
    assert [m[3] for m in g.phase if m and m[2]==slot]==[0,1,0]
    expected = g.copy()
    # The independent comparison keeps the other speaker's pending report.
    expected.phase[0] = expected.phase[2] = expected.phase[3] = None
    expected.bank[:,:,:,slot] = 0
    expected.sources[slot] = 'Milo'
    del expected.last[normalize(src)]
    g.save(path)
    resumed = Session.load(path)
    for session in (g,resumed):
        session.reuse_speaker(src,'Milo')
    return expected,resumed


def probe(g,expected,person):
    same_state(g,expected)
    # Each read starts on a fresh copy so an earlier read cannot flush the queue.
    board = g.board()
    bill,kai = map(g.people.index,['Bill','Kai'])
    assert board[kai,0]=='blue'
    # Will alone reported Bill’s job. Retiring Will as a person keeps that
    # report, while retiring the same spelling as a speaker removes it.
    assert board[bill,2]==('pilot' if 'Will' in g.sources else 'Unknown')
    if person:
        assert (board[g.people.index('Milo')]=='Unknown').all()
        assert (board[bill,3:]=='Unknown').all()
        questions = [('Who follows Will?', 'Unknown'),('Who follows Milo?', 'Unknown'),
                     ('Who does Bill follow?', 'Unknown'),('Who does Milo follow?', 'Unknown')]
        fresh = g.copy()
        report(fresh,'Will: Milo follows Bill.')
        report(fresh,'Bill: Bill follows Milo.')
        assert fresh.ask('Who follows Milo?')[0]=='Bill'
        assert fresh.ask('Who does Milo follow?')[0]=='Bill'
    else:
        assert board[bill,0]=='Unknown'
        questions = [('Who follows Will?', 'Bill'),('Who follows Bill?', 'Will'),
                     ('Who does Will follow?', 'Bill'),('Who does Bill follow?', 'Will')]
        fresh = g.copy()
        report(fresh,'Milo: Bill likes green.')
        assert fresh.query('Bill','likes')[0]=='green'
    for q,label in questions:
        assert g.copy().ask(q)[0]==label,(q,label)
    return len(questions)


def refusals(net):
    g = Session(net)
    for name in PEOPLE[:-1]:
        report(g,f'Will: {name} likes red.')
    def refused(text,reason):
        before = g.copy()
        line = g.tell(text)
        assert line['error']==reason,line
        same_state(g,before)
        return text
    # A two-person report with one free person address must allocate neither
    # the first new person nor the new reporter.
    yield refused('Bill: Milo follows Lily.','No free person slot.')
    for src in SOURCES[1:]:
        report(g,f'{src}: Will trusts Bill.')
    yield refused('Nico: Milo follows Bill.','No free source slot.')
    report(g,f'Will: {PEOPLE[-1]} likes blue.')
    yield refused('Will: Bill follows Milo.','No free person slot.')
    yield refused('Will: Milo helps Bill.','No free person slot.')
    yield refused('Nico: Bill helps Will.','No free source slot.')
    for kind in ('reuse','reuse_speaker'):
        for old,new in [('Absent','Milo'),('Will','bILL'),('Will','will'),
                        *[('Will',word) for word in ('','Unknown','Conflict','him','her','them','Perth','Name2')]]:
            before = g.copy()
            try:
                getattr(g,kind)(old,new)
            except ValueError:
                same_state(g,before)
                yield f'{kind}({old!r}, {new!r})'
            else:
                raise AssertionError((kind,old,new))


def run(path):
    for seed in range(1,6):
        net = prior.Reader(seed)
        shared = fixture(net,0)
        for kind,names in [('person',PEOPLE),('speaker',SOURCES)]:
            person = kind=='person'
            for slot in range(len(names)):
                g = fixture(net,slot) if person and slot else shared.copy()
                expected,resumed = (replace_person if person else replace_speaker)(g,slot,path)
                g.save(path)
                restored = Session.load(path)
                for ticks in (0,128):
                    if ticks:
                        for session in (g,resumed,restored,expected):
                            session.wait(ticks)
                    for branch,label in [(g,'live'),(resumed,'reload_before'),(restored,'reload_after')]:
                        queries = probe(branch,expected,person)
                        yield (seed,kind,slot,'Will' if person else names[slot],label,ticks,queries,'pass')
        for case in refusals(net):
            yield (seed,'refusal','',case,'live',0,0,'pass')


if __name__=='__main__':
    if not __debug__:
        raise RuntimeError('Run without -O to enable assertions.')
    with TemporaryDirectory() as directory:
        rows = list(run(Path(directory)/'state.npz'))
    OUTPUT.parent.mkdir(exist_ok=True)
    with OUTPUT.open('w',encoding='utf8',newline='') as out:
        writer = csv.writer(out,lineterminator='\n')
        writer.writerow(['seed','test','slot','case','branch','ticks_after_reuse','independent_questions','result'])
        writer.writerows(rows)
    print(len(rows),'checks passed,',sum(row[-2] for row in rows),'independent questions')
