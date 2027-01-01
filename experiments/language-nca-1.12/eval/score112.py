"""Two independent tests of routing and of overlap under automatic routing."""
import gzip,json,random,tempfile
from pathlib import Path
from collections import defaultdict,Counter
import torch
from lnca.io import ROOT,write
from lnca.tokens import GROUPS,SOURCE,PERSON
from lnca.planner import EDGES
from lnca.tasks import question
from .worlds import NAMES
from .overlap112 import read
from writer112 import Writer112,resolve
from writer111 import Writer111
from writer110 import description
from reader17 import Reader17
from history17 import snapshot
from chat import execute
import xdb18

CFG=read('eval/protocol112.json')
REPLIES=['no','unsure','yes']
ORDERS=['ABCFQ','ACBQF','QABFC','CABQF']
def worlds():
    rng=random.Random(CFG['seed'])
    for x in read('challenge112/panel.json'):
        for k,source in enumerate(SOURCE):
            reg=dict(zip(rng.sample(NAMES,12),rng.sample(PERSON,12)))
            p,q,v,w=list(reg)[:4]
            a,b=x['a'],x['b']
            if a not in EDGES:v=GROUPS[a][k]
            if b not in EDGES:w=GROUPS[b][(k+1)%4]
            if x['kind']=='subject':q=p
            elif x['kind']=='object':w=v
            elif x['kind']=='role':q=v
            else:assert x['kind']=='field'
            ops=[['WRITE',source,reg[name],f,reg.get(t,t)] for name,f,t in [(p,a,v),(q,b,w)]]
            assert ops[0][2:4]!=ops[1][2:4]
            assert all(op[2]!=op[4] and op[4] in GROUPS[op[3]] for op in ops)
            facts=[description(op,reg)+'.' for op in ops]
            questions=[question(p,[a]),question(q,[b])]
            for variant,expected in CFG['variants'].items():
                follow=x[variant].format(p=p,q=q,v=v,w=w)
                values=dict(A=facts[0],B=facts[1],C='Thanks for waiting.',Q=questions[k%2],F=follow)
                labels=dict(A='FACT',B='FACT',C='CHAT',Q='QUESTION',F='FOLLOWUP')
                order=ORDERS[k]
                yield dict(id=x['id'],kind=x['kind'],variant=variant,reg=reg,source=source,year=2018,
                    turns=[values[z] for z in order],roles=[labels[z] for z in order],facts=facts,followup=follow,
                    expected=expected,ops=ops,queries=questions)

def policy(d):
    return [(c['status'],c['candidate']) for c in d['claims']]

def predictions(rows,writer):
    batch=[(r['turns'],r['reg'],r['source'],r['year']) for r in rows]
    forced=[r['roles'] for r in rows]
    main=writer.details(batch)
    oracle=writer.details(batch,forced)
    old=Writer111(11,writer.initial)
    baseline=old.details([(r['facts'],r['followup'],*b[1:]) for r,b in zip(rows,batch)])
    control=Writer112(11,writer.initial)
    control.binder=old.model
    original=control.details(batch,forced)
    rest={k:Writer112(k,writer.initial).details(batch) for k in CFG['replicas']}
    for i,(r,d) in enumerate(zip(rows,main)):
        r['decision']=d
        r['predictions']={'1.12':policy(d),'1.11':policy(baseline[i]),'given_roles':policy(oracle[i]),
           'old_binder':policy(original[i]),'ignore':[('REVIEW',op) for _,op in policy(oracle[i])],
           **{f'seed{k}':policy(v[i]) for k,v in rest.items()}}

def standalone(writer):
    reg=dict(zip(NAMES[:12],PERSON))
    tasks=read('challenge112/turns.json')
    seen=set(read('results/overlap112.json')['single'])
    data=[(x['text'].format(p=NAMES[0],q=NAMES[1]),reg) for x in tasks]
    outputs=writer.details([([t],r,'S0',2018) for t,r in data])
    by=defaultdict(Counter);counts=defaultdict(Counter);traces=[]
    for i,((text,_),x,d) in enumerate(zip(data,tasks,outputs)):
        y=x['kind'];route=d['routes'][0]
        guess=route['kind']
        proposed=any(c['status']=='REVIEW' for c in d['claims'])
        by[y][guess]+=1
        for g in ['all',y]+(['clean'] if i not in seen else []):
            counts[g].update(n=1,right=int(guess==y),raw=int(route['raw']==y),
                direct=int(proposed),unwanted=int(proposed and y!='FACT'))
        traces.append(dict(text=text,expected=y,route=route,direct=proposed))
    return dict(counts=counts,confusion=by,items=traces)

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
    clean=set(read('results/overlap112.json')['clean'])
    groups=defaultdict(lambda:defaultdict(Counter))
    pairs=defaultdict(lambda:defaultdict(lambda:defaultdict(list)))
    confusion=defaultdict(Counter)
    routing=Counter()
    for r in rows:
        labels=['all',r['kind'],r['variant']]
        if r['id'] in clean:labels.append('clean')
        roles=[x['kind'] for x in r['decision']['routes']]
        f=roles[r['roles'].index('FOLLOWUP')]
        routing[f]+=1
        for method,pred in r['predictions'].items():
            exact=pred==list(zip(r['expected'],r['ops']))
            # Score each gold operation by identity even if the number/order of proposals is wrong.
            c=Counter(n=1,exact=int(exact),questions=sum(s=='ASK' for s,op in pred),
                unsolicited=sum(op not in r['ops'] and s=='REVIEW' for s,op in pred))
            if method=='1.12':
                c.update(roles=int(roles==r['roles']),joint=int(exact and roles==r['roles']))
            for required,gold in zip(r['expected'],r['ops']):
                status=next((s for s,op in pred if op==gold),'MISSING')
                ok=status==required
                c.update(claims=1,right=int(ok),needed=int(required=='ASK'),
                    targeted=int(ok and required=='ASK'),unneeded=int(status=='ASK' and required=='REVIEW'),
                    missed_review=int(status=='REVIEW' and required=='ASK'),missing=int(status=='MISSING'))
                if method=='1.12':confusion[required][status]+=1
            for group in labels:
                groups[group][method].update(c)
                if r['variant'] in ('first','second'):
                    pairs[group][method][r['id'],r['source']].append(exact)
    switches={g:{m:sum(all(v) for v in d.values()) for m,d in ms.items()} for g,ms in pairs.items() if g not in ('first','second')}
    return dict(groups=groups,switches=switches,confusion=confusion,followup=routing)

def evaluate():
    from freeze import verify
    verify()
    torch.set_num_threads(2)
    rows=list(worlds())
    assert len(rows)==768
    model=Writer112(CFG['default'])
    predictions(rows,model)
    return dict(turns=standalone(model),storage=replay(rows),**summarize(rows)),rows

if __name__=='__main__':
    report,rows=evaluate()
    write(ROOT/'results/score112.json',report)
    data=b''.join((json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n').encode() for x in rows)
    (ROOT/'results/traces112.jsonl.gz').write_bytes(gzip.compress(data,mtime=0))
    print('Main',dict(report['groups']['all']['1.12']))
    print('Roles',report['turns']['counts'],report['followup'])
    print('Policy',report['confusion'],report['switches']['all'])
    print('Replay',report['storage'])
