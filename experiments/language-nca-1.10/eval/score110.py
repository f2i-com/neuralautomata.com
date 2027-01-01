"""Frozen decision evaluation with separate clarification and XDB checks."""
import gzip,json,random,tempfile
from pathlib import Path
from collections import Counter,defaultdict
import torch
from lnca.io import ROOT,write
from lnca.planner import EDGES
from lnca.tokens import GROUPS,SOURCE,PERSON
from lnca.tasks import question
from .worlds import NAMES
from writer110 import Writer110,resolve
from writer19 import Writer19
from reader17 import Reader17
from history17 import snapshot
from chat import execute
import xdb18

def read(key):
    return json.loads((ROOT/key).read_bytes())

CFG=read('eval/protocol110.json')
REPLIES=['no','unsure','yes']
def worlds():
    rng=random.Random(CFG['seed'])
    clean=set(read('results/overlap110.json')['clean_ids'])
    for template in read('challenge110/panel.json'):
        if template['id'] not in clean:continue
        a,b=template['a'],template['b']
        for source in SOURCE:
            reg=dict(zip(rng.sample(NAMES,12),rng.sample(PERSON,12)))
            p,q,v,w=list(reg)[:4]
            if a not in EDGES:v=GROUPS[a][SOURCE.index(source)]
            if b not in EDGES:w=GROUPS[b][(SOURCE.index(source)+1)%4]
            fields=[a,b]
            rendered=dict(p=p,q=q,v=v,w=w,article_a='an' if v=='artist' else 'a',article_b='an' if w=='artist' else 'a')
            ops=[['WRITE',source,reg[name],f,reg.get(t,t)] for name,f,t in zip((p,q),fields,(v,w))]
            for variant,expected in CFG['variants'].items():
                report=template[variant].format(**rendered)
                yield dict(id=template['id'],variant=variant,reg=reg,text=report,source=source,year=2018,
                           ops=ops,expected=expected,queries=[question(p,[a]),question(q,[b])])

def inputs(rows):
    return [(r['text'],r['reg'],r['source'],r['year']) for r in rows]

def predictions(rows,writer):
    batch=inputs(rows)
    primary=writer.details(batch)
    base=Writer19(features=writer.features).details(batch)
    replicas={k:Writer110(k,writer.features).details(batch) for k in CFG['replications']}
    for i,(r,d,old) in enumerate(zip(rows,primary,base,strict=True)):
        def policy(report):
            out=[(c['status'],c['candidate']) for c in report['claims']]
            return out if len(out)==2 else [('HOLD',None)]*2
        cs=d['claims']
        main=policy(d)
        raw=[(c['raw'],c['candidate']) for c in cs] if len(cs)==2 else main
        common='ASK' if any(t=='ASK' for t,o in main) else 'HOLD' if any(t=='HOLD' for t,o in main) else 'REVIEW'
        r['decision']=d
        r['predictions']={'1.10':main,'raw':raw,'always_ask':[('ASK',op) for _,op in main],
            'one_decision':[(common,op) for _,op in main],
            'swap':[(main[1-j][0],op) for j,(_,op) in enumerate(main)],
            # The single-record writer can emit at most one operation. Credit it if compatible.
            '1.9':[('REVIEW',old['action']) if old['action']==op else ('HOLD',None) for op in r['ops']],
            **{f'seed{k}':policy(v[i]) for k,v in replicas.items()}}
        r['oldAction']=old['action']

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
    groups=defaultdict(lambda:defaultdict(Counter))
    paired=defaultdict(lambda:defaultdict(list))
    confusion=defaultdict(Counter)
    frame=Counter()
    for r in rows:
        for method,guesses in r['predictions'].items():
            flags=[]
            c=Counter(n=1)
            for j,((status,op),required,gold) in enumerate(zip(guesses,r['expected'],r['ops'],strict=True)):
                right=status==required and (required=='HOLD' or op==gold)
                flags.append(right)
                c.update(claims=1,right=int(right),policy=int(status==required),
                    ask=int(status=='ASK'),needed=int(required=='ASK'),targeted=int(right and required=='ASK'),
                    overask=int(status=='ASK' and required!='ASK'),
                    uncertain_review=int(status=='REVIEW' and required=='ASK'),
                    denied_review=int(status=='REVIEW' and required=='HOLD'),
                    direct=int(right and required=='REVIEW'),affirmed=int(required=='REVIEW'),
                    wrong_fact=int(status!='HOLD' and op!=gold))
                if method=='1.10':
                    confusion[required][status]+=1
                    if j<len(r['decision']['claims']):
                        d=r['decision']['claims'][j]
                        c.update(linked=int(right and required=='ASK' and bool(d['cue'])))
            c.update(exact=int(all(flags)))
            for key in ['all',r['variant']]:
                groups[key][method].update(c)
            if r['variant'] in ('first','second'):paired[method][r['id'],r['source']].append(all(flags))
            if method=='1.10':frame[r['id']]+=int(all(flags))
    return dict(groups=groups,confusion=confusion,swaps={k:sum(all(v) for v in d.values()) for k,d in paired.items()},
                frame_totals=frame)

def evaluate():
    from freeze import verify
    verify()
    torch.set_num_threads(2)
    rows=list(worlds())
    assert rows
    predictions(rows,Writer110(CFG['default']))
    storage=replay(rows)
    return dict(storage=storage,**summarize(rows)),rows

if __name__=='__main__':
    report,rows=evaluate()
    write(ROOT/'results/score110.json',report)
    data=b''.join((json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n').encode() for x in rows)
    (ROOT/'results/traces110.jsonl.gz').write_bytes(gzip.compress(data,mtime=0))
    print('Main',dict(report['groups']['all']['1.10']))
    print('Policy',report['confusion'],report['swaps'])
    print('Replay',report['storage'])
