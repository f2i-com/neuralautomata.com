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
           hint=r.get('context'),core=grade["focus"],limit=grade["limit"],verified=r.get("verified",False))
    for name in ['raw','shown']:
        d=grade[name+'Social']
        t[name+'Flags']={k:d.get(k) for k in ('questions','repeat','topical','advice','closed','leak')}
        t[name+'Flags']['rival']=bool(d.get('distractor') or d.get('old') or d.get('replaced'))
    return t
def build(root,dest,dry):
    study=root/'eval'/('dry' if dry else 'release')
    recs=read(root/'eval/reserved.jsonl')
    gold={(r['group'],r['side']):r for r in read(root/'eval/grading.jsonl')}
    tables={}
    if not dry:
        complete=json.loads((study/'complete.json').read_text())
        assert complete['totals']['errors']==0 and complete['totals']['records']==36648
    for test in ['live71','fixed71']:
        tables[test]={}
        for tag in ['prior','candidate','reader','app','heuristic','always','never','final']:
            src=study/test/(tag+'.jsonl')
            if tag=='final':src=(study if dry else root/'eval/privacy')/test/'app.jsonl'
            rows=read(src)
            entries={idof(r):r for r in rows}
            assert len(entries)==len(rows)==696
            tables[test][tag]=entries
    sessions={}
    for r in sorted(recs,key=idof):
        k=idof(r)
        item=gold[r['group'],r['side']]
        session=sessions.setdefault(k[:2],dict(label=item['a'],second=item['b'],side=k[1],turns=[]))
        assert len(session['turns'])==r['turn']
        turn=dict(q=r['question'],task=r['family'])
        for suite,t in tables.items():
            turn[suite]={}
            for tag,c in t.items():
                item=c[k]
                assert item['question']==turn['q']
                turn[suite][tag]=compress(item)
                if suite=='fixed71':
                    assert item['supplied']==r['history']
                else:
                    assert item['supplied']==[[p['q'],p[suite][tag]['reply']] for p in session['turns']]
        session['turns'].append(turn)
    assert len(sessions)==32 and all(18<=len(s['turns'])<=26 for s in sessions.values())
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
