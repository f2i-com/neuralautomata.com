"""Frozen direction, quoted speech and mixed-turn study."""
import gzip,json,random,tempfile
from pathlib import Path
from collections import Counter,defaultdict
import torch
from lnca.io import ROOT,write
from lnca.tokens import PERSON,SOURCE,GROUPS,VALUES
from lnca.planner import EDGES
from eval.worlds import NAMES
from eval.overlap115 import read
from .writer import Writer115,resolve
from writer115 import Writer115 as Original,checked115 as first_check
from writer114 import Writer114
from writer112 import message
from review114 import checked114
from .writer import checked115 as checked
from eval.continuity114 import proposal
from writer110 import description
from history17 import snapshot
from .freeze import verify
import xdb18

CFG=read('revision/protocol.json')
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
    for case in read('second115/panel.json'):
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

EDITS=('quote','mixed','short')
PAIRS=[('quote','report'),('mixed','question'),('short','keep')]

def head_only(w,r):
    # Diagnostic with supplied argument positions. No XDB state or rule-based routing in the head.
    lookup={k.casefold():v for k,v in r['reg'].items()}
    lookup.update({v.casefold():v for v in VALUES})
    ms=message(r['text'])
    ids=[lookup.get(m[0].casefold()) for m in ms]
    a,b=r['original'][4],r['replacement'][4]
    indices=[i for i,x in enumerate(ids) if x in (a,b)]
    if len(indices)!=2:return dict(intent='unavailable',target=None)
    p,t=w.score(ms,ids,indices)
    dest=max(indices,key=lambda i:t[i][0]-t[i][1])
    return dict(intent=max(p,key=p.get),target=ids[dest])

def predict(rows):
    inputs=[([r['text']],r['reg'],r['source'],r['year'],r['events']) for r in rows]
    main=Writer115()
    old=Writer114(initial=main.base.initial)
    methods={'1.15':main.details(inputs),'1.14':old.details(inputs),'first':Original(initial=main.base.initial).details(inputs)}
    for k in CFG['replicas']:methods[str(k)]=Writer115(k,main.base.initial).details(inputs)
    for i,r in enumerate(rows):
        r['head']=head_only(main,r)
        r['decision']=methods['1.15'][i]
        r['proposals']={}
        r['intents']={}
        for name,ds in methods.items():
            d=ds[i]
            f=checked114 if name=='1.14' else first_check if name=='first' else checked
            r['proposals'][name]=proposal(f(d,r['reg']))
            route=d['routes'][0]
            r['intents'][name]=dict(kind=route['kind'],intent=route.get('interpretation',{}).get('intent'),
                direction=route.get('direction',{}).get('decision'))
        r['proposals']['raw']=proposal(r['decision'])
        r['intents']['raw']=r['intents']['1.15']
        r['expected']=[dict(status='REVIEW',mode='correction',op=r['replacement'],seq=r['seq'])] if r['variant'] in EDITS else []

def summarize(rows):
    clean=set(read('revision/overlap.json')['clean'])
    groups=defaultdict(lambda:defaultdict(Counter))
    matched=defaultdict(lambda:defaultdict(dict))
    head=defaultdict(Counter)
    for r in rows:
        v=r['variant'];editing=v in EDITS;key=(r['id'],r['source'])
        z=r['head']
        should_change=z['intent'] in ['edit','tentative'] and z['target']==r['replacement'][4]
        target=r['original'][4] if v=='keep' else r['replacement'][4]
        head[v].update(n=1,available=int(z['intent']!='unavailable'),change=int(should_change),
                       edit=int(z['intent']=='edit'),report=int(z['intent']=='reported'),
                       destination=int(z['target']==target))
        for name,items in r['proposals'].items():
            info=r['intents'][name]
            exact=items==r['expected']
            ready=[p for p in items if p['mode']!='check' and p['status'] in ('ASK','REVIEW')]
            eligible=len(ready)==1 and ready[0]['seq']==r['seq'] and ready[0]['op']==r['replacement']
            explicit=exact and (editing or (v=='keep' and info['direction']=='keep') or
                       (v=='report' and info['intent']=='reported') or (v=='question' and info['kind']=='QUESTION'))
            c=Counter(n=1,exact=int(exact),explicit=int(explicit),empty=int(not items),
                      review=sum(p['status']=='REVIEW' for p in items),eligible=len(ready),
                      right=int(eligible and editing),wrong=sum(not editing or p['op']!=r['replacement'] for p in ready),
                      ask=sum(p['status']=='ASK' for p in items))
            tags=['all',v,r['field'],'positive' if editing else 'negative']
            if r['id'] in clean:tags+=['clean','clean '+v]
            for tag in tags:groups[tag][name].update(c)
            matched[name][key][v]=(exact,explicit,eligible if editing else not items)
    paired=defaultdict(lambda:defaultdict(Counter))
    for name,tests in matched.items():
        for (code,speaker),t in tests.items():
            assert set(t)==set(CFG['variants'])
            for a,b in PAIRS:
                c=Counter(n=1,exact=int(t[a][0] and t[b][0]),explicit=int(t[a][1] and t[b][1]),
                          confirmed=int(t[a][2] and t[b][2]))
                for k in [a,'all']+(['clean'] if code in clean else []):paired[name][k].update(c)
    return dict(groups=groups,paired=paired,head=head)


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
    write(ROOT/'revision/score.json',report)
    data=b''.join((json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n').encode() for x in rows)
    (ROOT/'revision/traces.jsonl.gz').write_bytes(gzip.compress(data,mtime=0))
    for group in ['all',*CFG['variants']]:print(group,report['groups'][group]['1.15'])
    print('Pairs',report['paired']['1.15'],'Reopened',report['storage']['appended'])
