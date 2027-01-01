"""Evaluate exact paths at learned time cutoffs before and after independent history edits."""
from collections import Counter
import json,random,subprocess
import numpy as np
import torch
from lnca.io import ROOT,write,digest
from lnca.tokens import SOURCE,PERSON,GROUPS
from reader16 import Reader16
from reader17 import Reader17
from history17 import snapshot
from chat import execute
from freeze import check
from .worlds import registry

FORMS=('now','numbered','past','both')
SCENES=('base','correct_past','change_current')
OUT=ROOT/'results'

def make_world(q,r):
    reg=registry(r,q['start'])
    start=reg[q['start']]
    fields=q['fields']
    y=int(q['year'])
    d=len(fields)-1
    pool=r.sample([p for p in PERSON if p!=start],11)
    values=r.sample(GROUPS[fields[-1]],4)
    source=r.choice(SOURCE)
    paths=[]
    events=[]
    for k in (0,1):
        lane=[start]+pool[k*d:(k+1)*d]
        path=[]
        for i,(p,f,v) in enumerate(zip(lane,fields,lane[1:]+[values[k]],strict=True)):
            s=r.choice(SOURCE) if i else source
            when=(y if not i else y-r.randint(0,4)) if k==0 else y+r.randint(1,3)
            events.append([when,'WRITE',s,p,f,v])
            path.append(dict(person=p,field=f,value=v,sources=[s]))
        paths.append(path)
    r.shuffle(events)
    scenes=[events]
    for k,when in [(0,y),(1,y+4)]:
        last=paths[k][-1]
        scenes.append(events+[[when,'WRITE',last['sources'][0],last['person'],last['field'],values[k+2]]])
    # The oracle is built from the intended routes, independently of the log sort.
    expected=[]
    for k,path in enumerate(paths):
        edited=path[:-1]+[dict(path[-1],value=values[k+2])]
        expected.append([path,edited if k==0 else path,edited if k==1 else path])
    return dict(id=q['id'],registry=reg,plan=(start,fields),year=y,identifier=int(q['identifier']),
                scenes=scenes,expected=expected,questions={a:q[a] for a in FORMS})

def worlds(cfg):
    r=random.Random(cfg['seed_worlds'])
    rows=[make_world(q,r) for q in json.loads((ROOT/'challenge/panel.json').read_bytes())]
    assert Counter(len(w['plan'][1]) for w in rows)==dict.fromkeys(range(1,5),16)
    return rows

def tidy(trace):
    for t in trace:t['sources'].sort()
    return trace

def run_world(w,predictions):
    memory={}
    traces={}
    def read(p,year):
        if not p:return [[],[],[]]
        key=(p[0],tuple(p[1]),year)
        if key not in traces:
            if year not in memory:
                memory[year]=[(snapshot(log,year),snapshot(log,year,False)) for log in w['scenes']]
            paths=[]
            for cell,db in memory[year]:
                a,b=[tidy(execute(g,p,w['registry'].values())) for g in (cell,db)]
                assert a==b
                paths.append(a)
            traces[key]=paths
        return traces[key]
    for j,y in enumerate([w['year'],None]):
        assert read(w['plan'],y)==w['expected'][j]
    w['decisions']={}
    for form,models in zip(FORMS,predictions,strict=True):
        current=form in ('now','numbered')
        y=None if current else w['year']
        want=w['expected'][int(current)]
        plans={k:(row['plan'],row.get('year')) for k,row in models.items()}
        row=models['1.7']
        nums=[int(n['word']) for n in row['numbers']] or [None]
        p=row['plan']
        plans.update(first=(p,nums[0]),last=(p,nums[-1]),latest=(p,None),
                     supplied_time=(p,y),ungated=(row['candidate'],row['year']))
        report={}
        for k,(plan,t) in plans.items():
            trace=read(plan,t)
            exact=bool(plan==w['plan'] and t==y and trace==want)
            report[k]=dict(year=t,plan=plan,time_ok=t==y,fields_ok=plan==w['plan'],exact=exact,
                base_answer=bool(trace[0] and trace[0][-1]['value']==want[0][-1]['value']),
                trace_ok=trace==want)
            if k in ('1.6','1.7'):report[k]['traces']=trace
        w['decisions'][form]=dict(result=report,numbers=row['numbers'],veto=row['rejected'],
                   support=row['support'],ambiguous=row['ambiguous'],order=row['order'],tags=row['tags'])
    return w

def score(cfg):
    rows=worlds(cfg)
    items=[(w['questions'][k],w['registry']) for w in rows for k in FORMS]
    old=Reader16()
    models={'1.6':old,'1.7':Reader17(features=old.features)}
    for seed in cfg['seeds'][1:]:
        models[str(seed)]=Reader17(f'context17-{seed}',f'scope-{seed}',f'selector-{seed}',features=old.features)
    results={k:list(m.details(items,explain=False)) for k,m in models.items()}
    for i,w in enumerate(rows):
        run_world(w,[{k:v[4*i+j] for k,v in results.items()} for j in range(4)])
    return rows

def summary(rows):
    totals={}
    for k in rows[0]['decisions']['now']['result']:
        counts={f:Counter() for f in FORMS}
        complete=0
        for w in rows:
            hits=[]
            for form in FORMS:
                v=w['decisions'][form]['result'][k]
                hits.append(v['exact'])
                c=counts[form]
                for item in ['exact','time_ok','fields_ok','base_answer','trace_ok']:c[item]+=int(v[item])
                c['no_plan']+=int(not v['plan'])
                c['wrong_plan']+=int(bool(v['plan']) and not v['exact'])
                c['depth_'+str(len(w['plan'][1]))]+=int(v['exact'])
            complete+=all(hits)
        totals[k]=dict(forms=counts,complete=complete)
    def delta(form):
        x=np.array([int(w['decisions'][form]['result']['1.7']['exact'])-
                    int(w['decisions'][form]['result']['1.6']['exact']) for w in rows])
        b=np.random.default_rng(17039).choice(x,(10000,len(x)),replace=True).mean(axis=1)
        return dict(gained=int(sum(x>0)),lost=int(sum(x<0)),interval=np.quantile(b,[.025,.975]).tolist())
    return dict(freeze=digest(ROOT/'freeze.json'),n=len(rows),models=totals,
                changes={f:delta(f) for f in ('now','numbered')})

def parity(rows):
    items=[dict(reg=w['registry'],q=w['questions'][f],logs=w['scenes']) for w in rows for f in FORMS]
    results=json.loads(subprocess.check_output(['node','eval/browser17.cjs'],cwd=ROOT,input=json.dumps(items).encode()))
    checks=[(w['id'],f,w['decisions'][f]) for w in rows for f in FORMS]
    max_error=0
    errors=[]
    for (key,f,x),js in zip(checks,results,strict=True):
        old=x['result']['1.6']
        new=x['result']['1.7']
        for k,v in dict(previous=old['plan'],current=new['plan'],year=new['year'],traces=new['traces'],
                        rejected=x['veto'],order=x['order']).items():
            if js[k]!=json.loads(json.dumps(v)):errors.append([key,f,k])
        max_error=max(max_error,abs(x['support']-js['support']))
        for a,b in zip(x['numbers'],js['numbers'],strict=True):
            max_error=max(max_error,abs(a['score']-b['score']))
            if any(a[k]!=b[k] for k in ('kind','index','word')):errors.append([key,f,'number'])
    return dict(n=len(checks),plans=len(checks)*2,grid_traces=len(checks)*len(SCENES),
                max_error=max_error,errors=errors)

def main():
    torch.set_num_threads(2)
    cfg=check()
    rows=score(cfg)
    report=summary(rows)
    for k,x in report['models'].items():
        print(k,[a['exact'] for a in x['forms'].values()],x['complete'],flush=True)
    write(OUT/'traces.json',rows)
    report['browser']=parity(rows)
    print(str(report['browser'])[:440])
    check()
    write(OUT/'scores.json',report)
    assert not report['browser']['errors']

if __name__=='__main__':main()
