"""Frozen study of commitment and withdrawal over two turns."""
import gzip,json,random,tempfile
from pathlib import Path
from collections import Counter,defaultdict
import torch
from lnca.io import ROOT,write
from lnca.tokens import PERSON,SOURCE,GROUPS,VALUES
from lnca.planner import EDGES
from .worlds import NAMES
from .continuity114 import read
from writer116 import Writer115,Writer116,resolve,OPEN,FOLLOW,reviewed116 as checked
from writer112 import message
from review115 import reviewed
from .continuity114 import proposal
from writer110 import description
from history17 import snapshot
from freeze import verify
import xdb18

CFG=read('eval/protocol116.json')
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
    for case in read('challenge116/panel.json'):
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
            msgs={v:[line.format(p=p,old=old,new=new,article_old='an' if old=='artist' else 'a',
                  article_new='an' if new=='artist' else 'a') for line in case[v]] for v in CFG['variants']}
            yield dict(id=case['id'],field=a,source=source,reg=reg,original=original,replacement=replacement,
                      distractor=distractor,year=2018),msgs

def initialize(path):
    cases=list(contexts())
    assert len(cases)==144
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

EDITS=('accept','reverse')
SETS={'adoption':('suggestion','accept','reject'),'switch':('cancel','reverse'),'all':CFG['variants']}

def heads(w,r):
    # Diagnostic only, using supplied operand positions and no application veto.
    lookup={k.casefold():v for k,v in r['reg'].items()}
    lookup.update({v.casefold():v for v in VALUES})
    result=[]
    for turn,text in enumerate(r['text']):
        ms=message(text)
        ids=[lookup.get(m[0].casefold()) for m in ms]
        pair=[i for i,x in enumerate(ids) if x in (r['original'][4],r['replacement'][4])]
        p,t=w.score(ms,ids,pair,w.reply if turn else w.opening,FOLLOW if turn else OPEN)
        result.append(max(p,key=p.get))
    return result

def predict(rows):
    inputs=[(r['text'],r['reg'],r['source'],r['year'],r['events']) for r in rows]
    main=Writer116()
    old=Writer115(initial=main.base.initial)
    methods={'1.16':main.details(inputs),'1.15':old.details(inputs)}
    for label,k in [('first',0),('last',1)]:
        methods[label]=main.details([([t[k]],*args) for t,*args in inputs])
    for k in CFG['replicas']:methods[str(k)]=Writer116(k,main.base.initial).details(inputs)
    for i,r in enumerate(rows):
        r['heads']=heads(main,r)
        r['decision']=methods['1.16'][i]
        r['proposals']={}
        for name,ds in methods.items():
            f=reviewed if name=='1.15' else checked
            r['proposals'][name]=proposal(f(ds[i],r['reg']))
        r['expected']=[dict(status='REVIEW',mode='correction',op=r['replacement'],seq=r['seq'])] if r['variant'] in EDITS else []

def summarize(rows):
    clean=set(read('results/overlap116.json')['clean'])
    groups=defaultdict(lambda:defaultdict(Counter))
    matched=defaultdict(lambda:defaultdict(dict))
    states=defaultdict(Counter)
    heads=defaultdict(Counter)
    for r in rows:
        v=r['variant'];editing=v in EDITS;key=(r['id'],r['source'])
        states[v][' / '.join(t.get('discussion',{}).get('state','fallback') for t in r['decision']['routes'])]+=1
        heads[v][' / '.join(r['heads'])]+=1
        for name,items in r['proposals'].items():
            exact=items==r['expected']
            ready=[p for p in items if p['mode']!='check' and p['status'] in ('ASK','REVIEW')]
            c=Counter(n=1,exact=int(exact),empty=int(not items),eligible=len(ready),
                      wrong=sum(not editing or p['op']!=r['replacement'] or p['seq']!=r['seq'] for p in ready),
                      ask=sum(p['status']=='ASK' for p in items))
            tags=['all',v,r['field'],'positive' if editing else 'negative']
            if r['id'] in clean:tags+=['clean','clean '+v]
            for tag in tags:groups[tag][name].update(c)
            matched[name][key][v]=exact
    paired=defaultdict(lambda:defaultdict(Counter))
    for name,tests in matched.items():
        for (code,speaker),t in tests.items():
            assert set(t)==set(CFG['variants'])
            for label,variants in SETS.items():
                paired[name][label].update(n=1,exact=int(all(t[v] for v in variants)))
    return dict(groups=groups,paired=paired,heads=heads,states=states)

def branch(d,value):
    return resolve(d,[value if c['status']=='ASK' else None for c in d['claims']])

def replay(path,rows,seed):
    batch=[]
    for i,r in enumerate(rows):
        d=checked(r['decision'],r['reg'])
        if any(c['status']=='ASK' for c in d['claims']):
            try:resolve(d)
            except ValueError:pass
            else:raise AssertionError('unanswered check')
        for k,reply in enumerate(REPLIES):
            for j,v in enumerate(branch(d,reply)):
                if d['claims'][j]['mode']=='check':assert not v['approved'] and v['action'] is None
                if v['action']:batch.append(dict(v,trial=144+3*i+k))
    changed=xdb18.apply_file(path,batch)
    again=xdb18.apply_file(path)
    assert changed['events']==again['events']==seed+[dict(v,seq=len(seed)+i+1) for i,v in enumerate(batch)]
    branches=defaultdict(list)
    for e in again['events'][len(seed):]:branches[e['trial']].append(e)
    tallies=defaultdict(lambda:defaultdict(Counter))
    for i,r in enumerate(rows):
        r['responses']={}
        for k,reply in enumerate(REPLIES):
            extra=branches[144+3*i+k];added=[e['action'] for e in extra]
            gold=[r['replacement']] if r['variant'] in EDITS else []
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
    write(ROOT/'results/score116.json',report)
    data=b''.join((json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n').encode() for x in rows)
    (ROOT/'results/traces116.jsonl.gz').write_bytes(gzip.compress(data,mtime=0))
    for group in ['all',*CFG['variants']]:print(group,report['groups'][group]['1.16'])
    print('Pairs',report['paired']['1.16'],'Reopened',report['storage']['appended'])
