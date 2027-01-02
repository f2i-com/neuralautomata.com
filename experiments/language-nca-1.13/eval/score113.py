"""Frozen study of contextual doubt and reviewed edits of saved evidence."""
import gzip,json,random,tempfile
from pathlib import Path
from collections import Counter,defaultdict
import torch
from lnca.io import ROOT,write
from lnca.tokens import PERSON,SOURCE,GROUPS
from lnca.planner import EDGES
from .worlds import NAMES
from .overlap113 import read
from writer113 import Writer113,resolve
from writer110 import description
from history17 import snapshot
from freeze import verify
import xdb18

CFG=read('eval/protocol113.json')
REPLIES=['no','unsure','yes']

def seed_event(op,reg,trial):
    text=description(op,reg)+'.'
    rev={v:k for k,v in reg.items()}
    p=rev[op[2]]
    v=rev.get(op[4],op[4])
    return dict(action=op,text=text,year=2012,approved=True,trial=trial,
                spans=dict(person=[0,len(p)],value=[len(text)-1-len(v),len(text)-1]))

def contexts():
    rng=random.Random(CFG['seed'])
    for case in read('challenge113/panel.json'):
        for k,source in enumerate(SOURCE):
            reg=dict(zip(rng.sample(NAMES,12),rng.sample(PERSON,12)))
            p,old,new,other=list(reg)[:4]
            a,b=case['a'],case['b']
            assert a!=b
            if a not in EDGES:old,new=GROUPS[a][k],GROUPS[a][(k+1)%4]
            if b not in EDGES:other=GROUPS[b][(k+2)%4]
            original=['WRITE',source,reg[p],a,reg.get(old,old)]
            replacement=['WRITE',source,reg[p],a,reg.get(new,new)]
            distractor=['WRITE',source,reg[p],b,reg.get(other,other)]
            msgs={v:case[v].format(p=p,old=old,new=new,article_old='an' if old=='artist' else 'a',
                  article_new='an' if new=='artist' else 'a') for v in CFG['variants']}
            yield dict(id=case['id'],field=a,source=source,reg=reg,original=original,replacement=replacement,
                      distractor=distractor,year=2018),msgs

def initialize(path):
    cases=list(contexts())
    assert len(cases)==192
    seed=[]
    for trial,(c,msg) in enumerate(cases):
        records=[c['original'],c['distractor']]
        if trial%2:records.reverse()
        for op in records:seed.append(seed_event(op,c['reg'],trial))
    created=xdb18.apply_file(path,seed)
    reopened=xdb18.apply_file(path)
    assert created['events']==reopened['events']==[dict(e,seq=i+1) for i,e in enumerate(seed)]
    rows=[]
    for i,(c,messages) in enumerate(cases):
        events=reopened['events'][2*i:2*i+2]
        seq=next(e['seq'] for e in events if e['action']==c['original'])
        for var,text in messages.items():
            rows.append(dict(c,variant=var,text=text,events=events,seq=seq))
    return rows,reopened['events']

def proposal(d):
    return [dict(status=c['status'],op=c['candidate'],mode=c.get('mode','new'),
                 seq=(c.get('previous') or {}).get('seq')) for c in d['claims']]

def predict(rows):
    batch=[([r['text']],r['reg'],r['source'],r['year'],r['events']) for r in rows]
    w=Writer113()
    primary=w.details(batch)
    older=w.base.details([t[:-1] for t in batch])
    models={str(k):Writer113(k,w.base.initial).details(batch) for k in CFG['replicas']}
    without=w.details([(*t[:-1],[e for e in t[-1] if e['seq']!=r['seq']]) for t,r in zip(batch,rows)])
    for i,(r,d) in enumerate(zip(rows,primary)):
        r['decision']=d
        r['proposals']={'1.13':proposal(d),'1.12':proposal(older[i]),'absent':proposal(without[i]),
                        **{k:proposal(v[i]) for k,v in models.items()}}
        v=r['variant']
        r['expected']=[] if v=='other' else [dict(status='ASK' if v in ('doubt','tentative') else 'REVIEW',
          mode='check' if v=='doubt' else 'correction',op=r['original'] if v=='doubt' else r['replacement'],seq=r['seq'])]

def summarize(rows):
    clean=set(read('results/overlap113.json')['clean'])
    groups=defaultdict(lambda:defaultdict(Counter))
    paired=defaultdict(lambda:defaultdict(list))
    for r in rows:
        for name,items in r['proposals'].items():
            exact=items==r['expected']
            ready=[p['op'] for p in items if p['status']=='REVIEW']
            ask=[p['op'] for p in items if p['status']=='ASK']
            expected=r['expected']
            correct_action=[(p['op'],p['status']) for p in items]==[(x['op'],x['status']) for x in expected]
            c=Counter(n=1,exact=int(exact),action=int(correct_action),ask=len(ask),direct=len(ready),
                  direct_new=int(ready==[r['replacement']]),ask_new=int(ask==[r['replacement']]),
                  wrong_direct=sum(x!=r['replacement'] for x in ready),
                  attached=sum(p['seq'] is not None for p in items),
                  empty=int(not items),held=sum(p['status']=='HOLD' for p in items))
            labels=['all',r['variant'],r['field']]
            if r['id'] in clean:labels+=['clean']
            for label in labels:groups[label][name].update(c)
            if r['variant'] in ('doubt','other'):paired[name][r['id'],r['source']].append(exact)
    return dict(groups=groups,paired={m:sum(all(v) for v in d.values()) for m,d in paired.items()})

def branch(d,value):
    return resolve(d,[value if c['status']=='ASK' else None for c in d['claims']])

def replay(path,rows,seed):
    batch=[]
    for i,r in enumerate(rows):
        d=r['decision']
        if any(c['status']=='ASK' for c in d['claims']):
            try:resolve(d)
            except ValueError:pass
            else:raise AssertionError('unanswered check')
        for k,reply in enumerate(REPLIES):
            for j,v in enumerate(branch(d,reply)):
                if d['claims'][j]['mode']=='check':assert not v['approved'] and v['action'] is None
                if v['action']:batch.append(dict(v,trial=192+3*i+k))
    changed=xdb18.apply_file(path,batch)
    again=xdb18.apply_file(path)
    assert changed['events']==again['events']==seed+[dict(v,seq=len(seed)+i+1) for i,v in enumerate(batch)]
    branches=defaultdict(list)
    for e in again['events'][len(seed):]:branches[e['trial']].append(e)
    tallies=defaultdict(lambda:defaultdict(Counter))
    for i,r in enumerate(rows):
        r['responses']={}
        for k,reply in enumerate(REPLIES):
            extra=branches[192+3*i+k];added=[e['action'] for e in extra]
            gold=[r['replacement']] if r['variant'] in ('short','correction') or r['variant']=='tentative' and reply=='yes' else []
            log=[(e['year'],*e['action']) for e in r['events']+extra]
            old=snapshot(log,2017);new=snapshot(log)
            def at(g,op):
                path=g.trace(op[2],[op[3]])
                assert path[0]['sources']==[r['source']]
                return path[0]['value']
            before=at(old,r['original']);now=at(new,r['original'])
            other=at(new,r['distractor'])
            assert before==r['original'][4] and at(old,r['distractor'])==r['distractor'][4]
            ok=now==(gold[0][4] if gold else before)
            stable=other==r['distractor'][4]
            r['responses'][reply]=dict(added=added,before=before,now=now,other=other,exact=added==gold)
            for group in ['all',r['variant']]:
                tallies[reply][group].update(n=1,events=len(extra),exact=int(added==gold),current=int(ok),
                    preserved=int(stable),unwanted=sum(op not in gold for op in added))
        assert r['responses']['no']==r['responses']['unsure']
    return dict(seed=len(seed),appended=len(batch),reopened=True,by_reply=tallies)

def evaluate():
    verify()
    torch.set_num_threads(2)
    with tempfile.TemporaryDirectory() as folder:
        path=Path(folder)/'memory.json'
        rows,seed=initialize(path)
        predict(rows)
        storage=replay(path,rows,seed)
    return dict(storage=storage,**summarize(rows)),rows

if __name__=='__main__':
    report,rows=evaluate()
    write(ROOT/'results/score113.json',report)
    data=b''.join((json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n').encode() for x in rows)
    (ROOT/'results/traces113.jsonl.gz').write_bytes(gzip.compress(data,mtime=0))
    for group in ['all',*CFG['variants']]:print(group,report['groups'][group]['1.13'])
    print('Pairs',report['paired'],'Reopened',report['storage']['appended'])
