"""Build a self-contained evidence viewer for the 32 paired-history conversations."""
import argparse,json
from pathlib import Path
from collections import Counter
BASE=Path(__file__).resolve().parent
def read(p):
    return list(map(json.loads,p.read_text(encoding='utf8').splitlines()))
def idof(r):return r['world'],r['side'],r['turn']
def compress(r):
    grade=r['grade']
    t=dict(draft=r['raw']['text'],reply=r['display'],raw=grade['raw'],shown=grade['shown'],
           action=r['action'],origin=r['origin'],prompt=r['prompt'],failure=r.get('failure'),
           hint=r.get('context'),core=grade['core'])
    for name in ['raw','shown']:
        d=grade[name+'Social']
        t[name+'Flags']={k:d[k] for k in ('questions','repeat','topical','rival','advice','updated','obsolete','closed')}
    return t
def build(root,dest,dry):
    study=root/'eval'/('dry' if dry else 'release')
    recs=read(root/'eval/reserved.jsonl')
    tables={};authors={}
    if not dry:
        complete=json.loads((study/'complete.json').read_text())
        assert complete['totals']['errors']==0
    for test in ['thread','sustained']:
        tables[test]={}
        for tag in ['prior','candidate','reader','app']:
            rows=read(study/test/(tag+'.jsonl'))
            entries={idof(r):r for r in rows}
            assert len(entries)==len(rows)==448
            tables[test][tag]=entries
    sessions={}
    for r in sorted(recs,key=idof):
        k=idof(r)
        session=sessions.setdefault(k[:2],dict(label=r['gold']['a'],second=r['gold']['b'],side=k[1],turns=[]))
        assert len(session['turns'])==r['turn']
        turn=dict(q=r['question'],task=r['family'])
        for suite,t in tables.items():
            turn[suite]={}
            for tag,c in t.items():
                item=c[k]
                assert item['question']==turn['q']
                turn[suite][tag]=compress(item)
                if suite=='sustained':
                    assert item['supplied']==r['history']
                else:
                    assert item['supplied']==[[p['q'],p[suite][tag]['reply']] for p in session['turns']]
        session['turns'].append(turn)
    assert len(sessions)==32 and all(len(s['turns'])==14 for s in sessions.values())
    html=(BASE/'transcripts.html').read_text(encoding='utf8')
    data=json.dumps(list(sessions.values()),ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
    assert html.count('/*DATA*/')==1
    html=html.replace('/*DATA*/',data).replace('/*PREVIEW*/','Layout test using the previous writer in both columns' if dry else '')
    dest.parent.mkdir(exist_ok=True,parents=True)
    dest.write_text(html,encoding='utf8',newline='\n')
    print(len(sessions),'sessions in',dest,dest.stat().st_size,'bytes')
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('root',type=Path);p.add_argument('dest',type=Path)
    p.add_argument('--dry',action='store_true')
    build(**vars(p.parse_args()))
