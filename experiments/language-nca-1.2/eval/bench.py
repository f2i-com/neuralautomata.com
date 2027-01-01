"""Measure transfer to unseen requests and replay every original length control."""
from collections import Counter
import json,gzip,random
import torch,numpy as np
from lnca.roles import Features,Reader12
from lnca.planner import Planner
from lnca.tasks import question
from lnca.cells import Grid
from lnca.runtime import exact
from lnca.tokens import SOURCE,PERSON,GROUPS,FIELDS
from lnca.io import ROOT,write,digest
from freeze import verify
from .worlds import blind,paired,middle,registry,event,step
OUT=ROOT/'results'

def cases(cfg):
    r=random.Random(cfg['new_world_seed'])
    for group in ('fresh','unsupported'):
        for a in json.loads((ROOT/f'fixtures/{group}.json').read_bytes()):
            reg=registry(r,a['start'])
            row=dict(id=a['id'],question=a['question'],registry=reg)
            if group=='unsupported':
                yield group,dict(**row,gold=None,reason=a['reason'])
                continue
            root=reg[a['start']]
            fields=a['fields']
            d=len(fields)
            others=r.sample([p for p in PERSON if p!=root],11)
            outcomes=r.sample(GROUPS[fields[-1]],2)
            speaker=r.choice(SOURCE)
            paths=[]
            for i in range(2):
                lane=[root]+others[i*(d-1):(i+1)*(d-1)]
                paths.append([event(speaker if not j else r.choice(SOURCE),p,f,v) for j,(p,f,v) in
                              enumerate(zip(lane,fields,lane[1:]+[outcomes[i]],strict=True))])
            events=paths[0]+paths[1][1:]
            r.shuffle(events)
            oracle=[list(map(step,path)) for path in paths]
            yield group,dict(**row,gold=(root,fields),events=events,edit=paths[1][0],oracle=oracle,
                             standard=question(a['start'],fields))

def predict(data,cfg):
    items=[(r['question'],r['registry']) for r in data]
    features=Features()
    old=Planner(features.reader)
    keys=['1.1']+[f'{kind}-{seed}' for kind in cfg['arms'] for seed in cfg['seeds']]
    for key in keys:
        reader=old if key=='1.1' else Reader12(key,features)
        pred=reader.infer(items)
        for row,(p,tags) in zip(data,pred,strict=True):
            row.setdefault('plans',{})[key]=p
            if key==cfg['selected']:row['decisions']=tags
    return keys

def grid(events):
    g=Grid()
    for op,s,p,f,v in events:
        if op=='WRITE':g.write(s,p,f,v)
        elif op=='RETRACT':g.retract(s,p,f)
        else:raise ValueError(op)
    return g

def trace(db,p):
    path=db.trace(*p) if p else []
    for t in path:t['sources'].sort()
    return path

def test_pair(row,keys,selected):
    g=grid(row['events'])
    row['both']={k:True for k in keys}
    row['paths']={k:[] for k in ['1.1',selected]}
    for i,want in enumerate(row['oracle']):
        if i:g.write(*row['edit'][1:])
        db=exact(row['events']+([row['edit']] if i else []))
        assert trace(db,row['gold'])==trace(g,row['gold'])==want
        for k,p in row['plans'].items():
            a=trace(g,p)
            assert a==trace(db,p)
            row['both'][k]&=a==want
            if k in row['paths']:row['paths'][k].append(a)
    assert row['oracle'][0][-1]['value']!=row['oracle'][1][-1]['value']

def summarize(rows,key):
    score=[0]*6
    rejected=0
    for r in rows:
        p=r['plans'][key]
        rejected+=p is None
        score[len(r['gold'][1])-1]+=int(p==r['gold'])
    return dict(by_depth=score,total=sum(score),rejected=rejected)

def paired_effect(rows,selected):
    a=np.array([int(r['both'][selected])-int(r['both']['1.1']) for r in rows])
    samples=np.random.default_rng(14412).choice(a,(10000,len(a)),replace=True).mean(1)
    return dict(gained=int((a==1).sum()),lost=int((a==-1).sum()),difference=float(a.mean()),
                interval=np.quantile(samples,[.025,.975]).tolist())

def save(name,records):
    b=''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in records)
    (OUT/(name+'.jsonl.gz')).write_bytes(gzip.compress(b.encode(),mtime=0))

def run():
    torch.set_num_threads(2)
    cfg=verify()
    selected=cfg['selected']
    protocol=json.loads((ROOT/'eval/protocol.json').read_bytes())
    groups=dict(fresh=[],unsupported=[],canonical=[],previous=list(blind(protocol)),pairs=list(paired(protocol)),middle=list(middle()))
    for group,r in cases(cfg):
        groups[group].append(r)
        if group=='fresh':
            groups['canonical'].append(dict(id=r['id'],registry=r['registry'],question=r['standard'],gold=r['gold']))
    assert [len(g) for g in groups.values()]==[144,36,144,72,600,2700]
    keys=predict(sum(groups.values(),[]),cfg)
    fresh=groups['fresh']
    for r in fresh:test_pair(r,keys,selected)
    for r in groups['pairs']:
        for e,want in zip(r['changes'],r['oracle'],strict=True):
            g=grid(r['events']+([e] if e else []))
            assert trace(g,r['gold'])==want
            for key in [selected,'1.1']:
                t=trace(g,r['plans'][key])
                r.setdefault('traces',{}).setdefault(key,[]).append(t)
    for r in groups['middle']:
        g=grid(r['events'])
        assert trace(g,r['gold'])==r['oracle']
        r['traces']={k:trace(g,r['plans'][k]) for k in [selected,'1.1']}
    reports={}
    for key in keys:
        report={k:summarize(group,key) for k,group in groups.items() if k!='unsupported'}
        report['unsupported_rejected']=sum(r['plans'][key] is None for r in groups['unsupported'])
        report['both']=sum(r['both'][key] for r in fresh)
        if key in [selected,'1.1']:
            report['paired_all_branches']=sum(r['traces'][key]==r['oracle'] for r in groups['pairs'])
            report['middle_traces']=sum(r['traces'][key]==r['oracle'] for r in groups['middle'])
        reports[key]=report
        print(key,report['fresh']['by_depth'],report['both'],report['unsupported_rejected'],
              *[report[k]['total'] for k in ('canonical','previous','pairs','middle')],flush=True)
    for k,group in groups.items():
        if k in ['pairs','middle']:save(k,group)
        else:write(OUT/(k+'.json'),group)
    verify()
    write(OUT/'report.json',dict(inputs=digest(ROOT/'freeze.json'),models=reports,paired=paired_effect(fresh,selected)))

if __name__=='__main__':run()
