"""Follow-up with a common, known opening. Freeze checks before reading any messages."""
from collections import Counter,defaultdict
import hashlib,json,re,sys,torch
from lnca.io import ROOT,write,digest
from review_study.application import Final116, final_review
from .continuity114 import proposal
from stance import freeze
from stance.writer import Writer117,reviewed117
from stance.train import predict,load
from stance.generator import examples
from stance.overlap import norm

HERE=ROOT/'contrast117'
OPEN='A friend suggested changing Perth to Sydney.'
REG={'Alice':'P0','Lance':'P1','Dana':'P2','Jin':'P3'}
EVENT=dict(seq=1,action=['WRITE','S0','P0','city','Perth'],year=2012)
TARGET=['WRITE','S0','P0','city','Sydney']
OBJECT=dict(lift='objection',pull='request',adopt='objection',cancel='request',denial='objection',quoted='objection')
EFFECT=dict(lift='ASK',adopt='REVIEW')
SEEDS=[11,23,47]
def lock():
    freeze.verify()
    return {p.name:digest(p) for p in [HERE/'text.json',HERE/'README.md',ROOT/'stance/locked.json',ROOT/'eval/contrast117.py']}
def verify():
    assert json.loads((HERE/'lock.json').read_bytes())==lock()
def audit():
    data=json.loads((HERE/'text.json').read_bytes())
    assert len(data)==len({g['id'] for g in data})==32
    targets={g['id']+'/'+k:norm(g[k]) for g in data for k in OBJECT}
    sought=set(targets.values())
    known=set()
    for seed in SEEDS:
        for s,_,_ in examples(seed):
            line=norm(s)
            if line in sought:known.add(line)
    return sorted(k for k,v in targets.items() if v in known)

def summarize(rows):
    stats=defaultdict(lambda:defaultdict(Counter))
    pairs=defaultdict(Counter)
    for i,r in enumerate(rows):
        kind=r['variant']
        for method,val in r['pred'].items():
            y=EFFECT.get(kind)
            for group in [kind,'all']+(['unseen'] if not r['match'] else []):
                stats[group][method].update(n=1,exact=int(val==y),ask=int(val=='ASK'),review=int(val=='REVIEW'),
                    unrequested=int(val is not None and not y),premature=int(val=='REVIEW' and y!='REVIEW'))
            if kind=='pull':
                a=rows[i-1];assert a['id']==r['id'] and a['variant']=='lift'
                pairs[method].update(n=1,exact=int(val is None and a['pred'][method]=='ASK'))
        for group in ['all',kind]+(['minimal'] if kind in ['lift','pull'] else [])+(['unseen'] if not r['match'] else []):
            stats[group]['head'].update(n=1,exact=int(r['head']['object']==OBJECT[kind]))
        if kind=='pull':
            a=rows[i-1]
            pairs['head'].update(n=1,exact=int(r['head']['object']=='request' and a['head']['object']=='objection'))
    return dict(groups=stats,pairs=pairs)

def run(overlap):
    verify()
    torch.set_num_threads(2)
    data=json.loads((HERE/'text.json').read_bytes())
    rows=[dict(id=g['id'],variant=k,text=g[k],match=g['id']+'/'+k in overlap,pred={}) for g in data for k in OBJECT]
    for r,h in zip(rows,predict(load(),[r['text'] for r in rows]),strict=True):r['head']=h
    inputs=[([OPEN,r['text']],REG,'S0',2018,[EVENT]) for r in rows]
    w=Writer117()
    for name in ['1.16','1.17','23','47']:
        net=w if name=='1.17' else Final116(initial=w.base.initial) if name=='1.16' else Writer117(int(name),initial=w.base.initial)
        check=final_review if name=='1.16' else reviewed117
        for r,d in zip(rows,net.details(inputs),strict=True):
            items=proposal(check(d,REG))
            if not items:r['pred'][name]=None
            elif len(items)==1 and items[0]['op']==TARGET and items[0]['mode']=='correction' and items[0]['seq']==1:
                r['pred'][name]=items[0]['status']
            else:r['pred'][name]='other'
            if name=='1.17':r['withdrawal']=d['routes'][-1].get('withdrawal')
    return summarize(rows),rows

if __name__=='__main__':
    if sys.argv[1:]==['--initialize']:
        if (HERE/'lock.json').exists():raise FileExistsError()
        write(HERE/'lock.json',lock())
    verify()
    matches=audit();write(HERE/'overlap.json',matches)
    report,rows=run(matches)
    write(HERE/'report.json',report);write(HERE/'traces.json',rows)
    print('Training matches',len(matches),'Pairs',dict(report['pairs']))
    print(dict(report['groups']['all']))
