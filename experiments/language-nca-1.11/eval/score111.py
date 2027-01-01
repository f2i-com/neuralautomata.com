"""Independent matched follow-ups. Score decisions before any simulated approval."""
import gzip,json,random,tempfile
from pathlib import Path
from collections import defaultdict,Counter
import torch
from lnca.io import ROOT,write
from lnca.tokens import GROUPS,SOURCE,PERSON
from lnca.planner import EDGES
from lnca.tasks import question
from .worlds import NAMES
from .overlap111 import read
from writer111 import Writer111,resolve
from writer110 import description
from reader17 import Reader17
from history17 import snapshot
from chat import execute
import xdb18

CFG=read('eval/protocol111.json')
REPLIES=['no','unsure','yes']
CHATTER=['I need to go soon.','Thanks for waiting.','Just a moment.','Anyway, how time flies.',
         'What a long day.','Back again.','I had a call.','It is getting late.','Thank you.','Sorry for the delay.']

def worlds():
    rng=random.Random(CFG['seed'])
    for x in read('challenge111/panel.json'):
        for k,source in enumerate(SOURCE):
            reg=dict(zip(rng.sample(NAMES,12),rng.sample(PERSON,12)))
            p,q,v,w=list(reg)[:4]
            a,b=x['a'],x['b']
            if a not in EDGES:v=GROUPS[a][k]
            if b not in EDGES:w=GROUPS[b][(k+1)%4]
            ops=[['WRITE',source,reg[name],f,reg.get(t,t)] for name,f,t in [(p,a,v),(q,b,w)]]
            facts=[description(op,reg)+'.' for op in ops]
            n=[0,2,6,10][k]
            turns=[facts[0],*CHATTER[:n//2],facts[1],*CHATTER[n//2:n]]
            for variant,expected in CFG['variants'].items():
                follow=x[variant].format(p=p,q=q,v=v,w=w)
                yield dict(id=x['id'],kind=x['kind'],variant=variant,reg=reg,source=source,year=2018,
                    turns=turns,facts=facts,followup=follow,expected=expected,ops=ops,
                    queries=[question(p,[a]),question(q,[b])])

def policy(d):
    cs=d['claims']
    return [(c['status'],c['candidate']) for c in cs] if len(cs)==2 else [('HOLD',None)]*2

def predictions(rows,writer):
    batch=[(r['turns'],r['followup'],r['reg'],r['source'],r['year']) for r in rows]
    main=writer.details(batch)
    rest={k:Writer111(k,writer.initial).details(batch) for k in CFG['replicas']}
    masked=writer.details(batch,mask=True)
    shorter=writer.details([(r['facts'],*b[1:]) for r,b in zip(rows,batch)])
    old=writer.initial.details([(' '.join([*r['facts'],r['followup']]),*b[2:]) for r,b in zip(rows,batch)])
    for i,(r,d) in enumerate(zip(rows,main)):
        m=policy(d)
        r['decision']=d
        r['predictions']={'1.11':m,'1.10':policy(old[i]),'no_focus':policy(masked[i]),
           'no_chatter':policy(shorter[i]),'ignore':[('REVIEW',op) for _,op in m],
           'always_ask':[('ASK',op) for _,op in m],'swap':[(m[1-j][0],op) for j,(_,op) in enumerate(m)],
           **{f'seed{k}':policy(v[i]) for k,v in rest.items()}}

def settle(d,answer):
    return resolve(d,[answer if c['status']=='ASK' else None for c in d['claims']])

def replay(rows):
    batch=[]
    prompts=[]
    for i,r in enumerate(rows):
        d=r['decision']
        for j,choice in enumerate(REPLIES):
            batch.extend(dict(x,trial=3*i+j) for x in settle(d,choice))
        prompts.extend((q,r['reg']) for q in r['queries'])
    with tempfile.TemporaryDirectory() as td:
        path=Path(td)/'test.json'
        created=xdb18.apply_file(path,batch)
        reloaded=xdb18.apply_file(path)
    expected=[{k:x[k] for k in ('approved','action','trial','text','spans','year')} for x in batch if x['action']]
    assert created['events']==reloaded['events']==[dict(x,seq=i) for i,x in enumerate(expected,1)]
    streams=defaultdict(list)
    for event in reloaded['events']:
        streams[event['trial']].append([event['year'],*event['action']])
    reader=Reader17()
    planned=[]
    for i in range(0,len(prompts),96):planned.extend(reader.details(prompts[i:i+96],explain=False))
    tally=defaultdict(Counter)
    for i,r in enumerate(rows):
        r['responses']={}
        for j,choice in enumerate(REPLIES):
            events=streams[3*i+j]
            intended=[op for op,t in zip(r['ops'],r['expected']) if t=='REVIEW' or (t=='ASK' and choice=='yes')]
            grid=snapshot(events)
            past=snapshot(events,2017)
            assert past.nbytes==0
            paths=[]
            for k,gold in enumerate(r['ops']):
                program=planned[i*2+k]
                plan=program['plan']
                trace=execute(grid,plan,r['reg'].values()) if plan else []
                target=gold[-1] if gold in intended else 'Unknown'
                address=(plan==(gold[2],[gold[3]]) and program['year'] is None and not program['ambiguous'])
                ok=address and len(trace)==1 and trace[0]['value']==target and trace[0]['sources']==([r['source']] if gold in intended else [])
                paths.append(dict(plan=plan,trace=trace,expected=target,correct=ok))
                tally[choice].update(questions=1,plans=int(address),answers=int(ok))
            exact=[e[1:] for e in events]==intended
            tally[choice].update(trials=1,events=len(events),exact=int(exact),both_answers=int(all(x['correct'] for x in paths)),
                                 extra=sum(e[1:] not in intended for e in events))
            r['responses'][choice]=dict(events=events,paths=paths,exact=exact)
        assert r['responses']['no']==r['responses']['unsure']
        if 'ASK' in [c['status'] for c in r['decision']['claims']]:
            try:resolve(r['decision'])
            except ValueError:pass
            else:raise AssertionError('Unanswered question reached review')
    return dict(submitted=len(batch),stored=len(expected),reopened=True,by_reply=tally)

def summarize(rows):
    clean=set(read('results/overlap111.json')['clean'])
    groups=defaultdict(lambda:defaultdict(Counter))
    pairs=defaultdict(lambda:defaultdict(lambda:defaultdict(list)))
    confusion=defaultdict(Counter)
    initial=Counter()
    for r in rows:
        labels=['all',r['kind'],r['variant']]
        if r['id'] in clean:labels.append('clean')
        for c in r['decision']['claims']:initial[c['initial']]+=1
        for method,pred in r['predictions'].items():
            flags=[]
            c=Counter(n=1)
            for (s,op),required,gold in zip(pred,r['expected'],r['ops'],strict=True):
                ok=s==required and op==gold
                flags.append(ok)
                c.update(claims=1,right=int(ok),ask=int(s=='ASK'),needed=int(required=='ASK'),
                    targeted=int(ok and required=='ASK'),unneeded=int(s=='ASK' and required=='REVIEW'),
                    missed_review=int(s=='REVIEW' and required=='ASK'),wrong_op=int(op!=gold),
                    held=int(s=='HOLD'))
                if method=='1.11':confusion[required][s]+=1
            c.update(exact=int(all(flags)))
            for group in labels:
                groups[group][method].update(c)
                if r['variant'] in ('first','second'):
                    pairs[group][method][r['id'],r['source']].append(all(flags))
    swaps={g:{m:sum(all(v) for v in d.values()) for m,d in ms.items()} for g,ms in pairs.items() if g not in ('first','second')}
    unchanged=sum(r['predictions']['1.11']==r['predictions']['no_chatter'] for r in rows)
    return dict(groups=groups,swaps=swaps,confusion=confusion,initial=initial,unchanged=unchanged)

def evaluate():
    from freeze import verify
    verify()
    torch.set_num_threads(2)
    rows=list(worlds())
    assert len(rows)==768
    predictions(rows,Writer111(CFG['default']))
    storage=replay(rows)
    return dict(storage=storage,**summarize(rows)),rows

if __name__=='__main__':
    report,rows=evaluate()
    write(ROOT/'results/score111.json',report)
    data=b''.join((json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n').encode() for x in rows)
    (ROOT/'results/traces111.jsonl.gz').write_bytes(gzip.compress(data,mtime=0))
    print('Main',dict(report['groups']['all']['1.11']))
    print('Policy',report['confusion'],report['swaps']['all'])
    print('Replay',report['storage'])
