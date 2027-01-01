"""Matched link stress test. Run python -B stress.py, or use --smoke for one paired trial per cell."""
import argparse
import csv
from collections import Counter
from pathlib import Path
from dialogue import Session, prior, Reader, REL

ROOT = Path(__file__).resolve().parent
NAMES = ['Távra Névik Elwén Solvi Bríka Orven Veyla'.split(),
         "Nëro Ysavi Kélna Sova-Rí Zevko Halu D'Vira".split()]
PASSIVE = {'follows':'followed', 'trusts':'trusted', 'helps':'helped'}
VERBS = tuple(PASSIVE)
STYLES = ('separate','coordinated','relative','passive')


def render(edges):
    simple = [f'{a} {verb} {b}' for a,verb,b in edges]
    active = [f'{verb} {b}' for a,verb,b in edges]
    passive = [f'is {PASSIVE[verb]} by {a}' for a,verb,b in reversed(edges)]
    return dict(
        separate='\n'.join(f'Ken: {s}.' for s in simple),
        coordinated='Ken: '+', '.join(simple[:-1])+(', and ' if len(edges)>2 else ' and ')+simple[-1]+'.',
        relative='Ken: '+edges[0][0]+' '+', who '.join(active)+'.',
        passive='Ken: '+edges[-1][2]+' '+', who '.join(passive)+'.')


def ask(g,question):
    try:
        return g.copy().ask(question)[0]
    except ValueError:
        return 'Rejected'


def describe(facts):
    return ' | '.join(' '.join(f) for f in facts)


def trial(g,text,edges):
    lines = g.feed(text)
    expected = Counter(('Ken','report',*edge) for edge in edges)
    writes = Counter((l['source'],l['act'],l['person'],l['relation'],l['value'])
                     for l in lines if not l['error'] and l['act'] in ('report','withdraw'))
    missing,extra = expected-writes,writes-expected
    backwards = sum(min(count,extra[s,act,b,v,a]) for (s,act,a,v,b),count in missing.items())
    # board() routes for seven ticks on a copy. Compare every non-Unknown
    # field, including any extra people or attributes introduced by the reader.
    board = [(p,r,str(b)) for p,row in zip(g.people,g.board())
             for r,b in zip(REL,row) if b!='Unknown']
    exact = set(edges)==set(board)
    first,verb,gold = edges[0]
    actor,last,end = edges[-1]
    direct = f'Who does {first} {verb[:-1]}?'
    incoming = f'Who {last} {end}?'
    negative = f'Who does {end} {last[:-1]}?'
    forward,inverse,absent = [ask(g,q) for q in (direct,incoming,negative)]
    # Remove all memory after the last write has left the routing queue.
    # Keep both name registries and conversational context.
    g.wait(7)
    assert not any(g.phase)
    g.damage(range(16))
    erased = ask(g,direct)
    return dict(text=text,expected=describe(edges),accepted=describe(writes.elements()),
        readout=describe(board),board_ok=int(exact),writes_ok=int(expected==writes),
        endpoint_omissions=sum(missing['Ken','report',*edge] for edge in (edges[0],edges[-1])),
        omitted=sum(missing.values()),extra=sum(extra.values()),reversed=backwards,
        direct_question=direct,direct=forward,direct_gold=gold,incoming_question=incoming,
        incoming=inverse,incoming_gold=actor,negative_question=negative,negative=absent,
        direct_ok=int(forward==gold),
        incoming_ok=int(inverse==actor),negative_ok=int(absent=='Unknown'),
        all_probes_ok=int((forward,inverse,absent)==(gold,actor,'Unknown')),erased=erased)


def run(smoke):
    for seed in ([1] if smoke else range(1,6)):
        net = Reader(seed)
        models = {'1.7':prior.Session(net),'1.8':Session(net)}
        for n in range(2,7):
            for pool,names in enumerate(NAMES[:1] if smoke else NAMES):
                for offset in range(1 if smoke else 3):
                    original = [(names[i],VERBS[(i+offset)%3],names[i+1]) for i in range(n)]
                    swap = [(b,v,a) for a,v,b in reversed(original)]
                    for order,edges in [('original',original),('swap',swap)]:
                        for style,text in render(edges).items():
                            for version,blank in models.items():
                                yield dict(version=version,seed=seed,links=n,pool=pool,
                                    offset=offset,order=order,style=style,
                                    **trial(blank.copy(),text,edges))


def aggregate(rows):
    for model in ('1.7','1.8'):
        for style in STYLES:
            for n in range(2,7):
                group = [r for r in rows if (r['version'],r['style'],r['links'])==(model,style,n)]
                paired = Counter((r['seed'],r['pool'],r['offset']) for r in group if r['board_ok'])
                counts = {k:sum(r[k] for r in group) for k in ('board_ok','writes_ok','omitted','endpoint_omissions','extra',
                    'reversed','direct_ok','incoming_ok','negative_ok','all_probes_ok')}
                yield dict(version=model,style=style,links=n,runs=len(group),expected_writes=n*len(group),
                    **counts,both_boards=sum(v==2 for v in paired.values()),
                    erased_unknown=sum(r['erased']=='Unknown' for r in group),
                    lost_correct=sum(r['direct_ok'] and r['erased']=='Unknown' for r in group))


def findings(summary,rows):
    lines = ['# Linked facts in a single report','',
        'Every input describes a path through three to seven invented names. Each edge records who follows, trusts or helps whom. We rotated the three verbs and reversed every edge while keeping its verb. The two name lists, three rotations, two directions and five checkpoints give 60 runs per table cell. These are matched variations of four sentence patterns, so the counts cannot estimate accuracy in free conversation.','',
        '## Exact memory boards','',
        '| Version | Form | 2 links | 3 | 4 | 5 | 6 | Both directions |',
        '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |']
    for version in ('1.7','1.8'):
        for style in STYLES:
            group = [r for r in summary if (r['version'],r['style'])==(version,style)]
            scores = ' | '.join(str(r['board_ok']) for r in group)
            both = sum(r['both_boards'] for r in group)
            lines.append(f'| {version} | {style} | {scores} | {both}/150 |')
    lines += ['', 'Each board must recover every expected fact and leave every other field unknown. The final column counts pairs where both the original and reversed paths were exact, pooled over all five lengths. Separate reports give one simple sentence per turn. Coordinated reports name the previous target again as the next actor. Relative reports use “who” for the previous target. Passive relatives describe the same path from the opposite end, so their order of mention also changes.','',
        '## Writes and reads','',
        '| Version | Exact writes | Omitted | Extra | Reversed | All three answers correct |',
        '| --- | ---: | ---: | ---: | ---: | ---: |']
    for version in ('1.7','1.8'):
        group = [r for r in summary if r['version']==version]
        scores = [sum(r[k] for r in group) for k in ('writes_ok','omitted','extra','reversed','all_probes_ok')]
        lines.append(f'| {version} | {scores[0]}/1200 | {scores[1]} | {scores[2]} | {scores[3]} | {scores[4]}/1200 |')
    linked = [r for r in summary if r['version']=='1.8' and r['style']!='separate']
    exact = [sum(r['board_ok'] for r in linked if r['links']==n) for n in range(2,7)]
    denominator = sum(r['runs'] for r in linked if r['links']==2)
    hidden = sum(r['all_probes_ok'] and not r['board_ok'] for r in rows if r['version']=='1.8')
    endpoints = sum(r['endpoint_omissions'] for r in linked)
    omissions = sum(r['omitted'] for r in linked)
    total = sum(r['runs'] for r in summary)
    blank = sum(r['erased_unknown'] for r in summary)
    before = sum(r['direct_ok'] for r in summary)
    lost = sum(r['lost_correct'] for r in summary)
    lines += ['', 'Each version receives 4,800 intended writes across 1,200 sessions. We compare accepted writes by speaker, action, actor, relationship and target, including duplicates and ignoring order. A reversed edge contributes one omission and one extra. Each question starts on an independent copy. We ask for the first target, the last actor and a missing outgoing link from the final person. These are single-edge probes. They do not test multi-hop reasoning.','',
        f'Across the three linked forms, 1.8 recovered every fact in {sum(exact[:3])}/{denominator*3} reports with two to four links, {exact[3]}/{denominator} with five and {exact[4]}/{denominator} with six. We also checked all interior links. The [first model](first/stress.md) passed the endpoint questions on 336 incomplete boards, which prompted the position-aware revision.','',
        f'After seven ticks we erased all 16 memory cells while keeping names and conversation cues. The first question then returned Unknown in {blank}/{total} sessions. Among the {before} sessions that answered correctly before erasure, {lost} changed to Unknown.','',
        'Run |python -B stress.py| to regenerate [the full records](results/stress.csv), [the grouped counts](results/stress-summary.csv) and this page.'.replace('|',chr(96))]
    return '\n'.join(lines)+'\n'


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--smoke',action='store_true',help='Short run without writing results')
    smoke = parser.parse_args().smoke
    rows = list(run(smoke))
    summary = list(aggregate(rows))
    if not smoke:
        folder = ROOT/'results'
        folder.mkdir(exist_ok=True)
        for name,records in [('stress.csv',rows),('stress-summary.csv',summary)]:
            with (folder/name).open('w',encoding='utf8',newline='') as f:
                writer = csv.DictWriter(f,fieldnames=list(records[0]),lineterminator='\n')
                writer.writeheader()
                writer.writerows(records)
        (ROOT/'stress.md').write_bytes(findings(summary,rows).encode())
    print(len(rows),'sessions,',sum(r['board_ok'] for r in rows),'complete boards')
