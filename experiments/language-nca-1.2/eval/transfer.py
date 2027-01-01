"""Both rounds on the independent second panel and on retained regression controls."""
import json,random,gzip,subprocess
from collections import Counter
import torch,numpy as np
from lnca.io import ROOT,write
from lnca.planner import Planner,plan
from lnca.roles import Features,Reader12
from lnca.tokens import SOURCE,PERSON,FIELDS,GROUPS
from lnca.tasks import question
from .worlds import registry,event,step
from .bench import grid,trace,paired_effect,summarize,save,OUT
from flex import Expanded
from seal import check,NAME
KEYS=['1.1','defer','pooled-11',NAME,'pooled_multi-23','pooled_multi-47']

def defer(tags,reg):
    out=[tag for w,tag in tags if tag!='THEN']
    if len(out)>=2 and out[0] in FIELDS and out[1] in reg.values() and out[-1]=='STOP':
        out.insert(len(out)-1,out[0])
        out=out[1:]
    return plan(out,reg)

def second():
    r=random.Random(75231)
    for group in ['panel','unsupported']:
        for item in json.loads((ROOT/f'challenge/{group}.json').read_bytes()):
            reg=registry(r,item['start'])
            row=dict(id=item['id'],question=item['question'],registry=reg)
            if group=='unsupported':
                yield dict(**row,gold=None,reason=item['reason'])
                continue
            start=reg[item['start']]
            fields=item['fields']
            n=len(fields)-1
            rem=r.sample([p for p in PERSON if p!=start],11)
            values=r.sample(GROUPS[fields[-1]],2)
            s=r.choice(SOURCE)
            paths=[]
            for j in range(2):
                lane=[start]+rem[j*n:(j+1)*n]
                path=[event(s if i==0 else r.choice(SOURCE),p,f,v)
                      for i,(p,f,v) in enumerate(zip(lane,fields,lane[1:]+[values[j]],strict=True))]
                paths.append(path)
            facts=paths[0]+paths[1][1:]
            r.shuffle(facts)
            yield dict(**row,gold=[start,fields],standard=question(item['start'],fields),
                       events=facts,edit=paths[1][0],oracle=[list(map(step,x)) for x in paths])

def infer(rows):
    features=Features()
    items=[(r['question'],r['registry']) for r in rows]
    for k in KEYS:
        if k=='defer':continue
        m=Planner(features.reader) if k=='1.1' else Reader12(k,features) if k=='pooled-11' else Expanded(k,features)
        for r,(p,details) in zip(rows,m.infer(items),strict=True):
            if k=='1.1':
                b=defer(details,r['registry'])
                r['plans']={'defer':list(b) if b else None}
            r['plans'][k]=list(p) if p else None
            if k==NAME:r['decisions']=details

def scored_pair(r):
    r['paths']={k:[] for k in KEYS}
    g=grid(r['events'])
    for j,want in enumerate(r['oracle']):
        if j:g.write(*r['edit'][1:])
        assert trace(g,r['gold'])==want
        for k,p in r['plans'].items():
            # A reverse request produces a set. It cannot equal any forward reference trace.
            if p and p[1][-1].startswith('inverse:'):
                t=None
            else:t=trace(g,p)
            r['paths'][k].append(t)
    r['both']={k:v==r['oracle'] for k,v in r['paths'].items()}
    assert r['both']=={k:p==r['gold'] for k,p in r['plans'].items()}

def jscheck(rows,engine='browser'):
    js="""
    global.window=global;
    for(const f of ['weights','expanded','cells','revised','routes','direction'])require('./viewer/'+f+'.js');
    const input=JSON.parse(require('fs').readFileSync(0,'utf8'));
    process.stdout.write(JSON.stringify(input.map(([q,r])=>{
      const {plan,oldPlan}=Lab12.decodeQuestion(q,r);
      return [plan,oldPlan].map(p=>p.person?[r[p.person],p.fields]:null);
    })));
    """
    if engine not in ('browser','revised'):raise ValueError(engine)
    js=js.replace("'revised'",repr(engine))
    inputs=json.dumps([(r['question'],r['registry']) for r in rows],ensure_ascii=False).encode()
    out=json.loads(subprocess.check_output(['node','-e',js],input=inputs,cwd=ROOT))
    errors=[]
    for r,(new,old) in zip(rows,out,strict=True):
        for k,p in [(NAME,new),('1.1',old)]:
            if p!=r['plans'][k]:errors.append(dict(id=r['id'],key=k,js=p,python=r['plans'][k]))
    return dict(comparisons=2*len(rows),errors=errors)

def run():
    torch.set_num_threads(2)
    check()
    challenge=list(second())
    groups={'panel':challenge[:144],'negative':challenge[144:]}
    assert len(groups['negative'])==36
    for group in ('previous','fresh','unsupported','canonical'):
        groups[group]=json.loads((OUT/f'{group}.json').read_bytes())
    for group in ('pairs','middle'):
        groups[group]=[json.loads(line) for line in gzip.open(OUT/f'{group}.jsonl.gz')]
    groups['standard']=[dict(id=r['id'],question=r['standard'],registry=r['registry'],gold=r['gold']) for r in groups['panel']]
    rows=sum(groups.values(),[])
    infer(rows)
    for r in groups['panel']+groups['fresh']:scored_pair(r)
    for group in ('pairs','middle'):
        for r in groups[group]:
            r['traces']={}
            for k in ('1.1',NAME):
                p=r['plans'][k]
                if group=='pairs':
                    ts=[]
                    for e in r['changes']:
                        g=grid(r['events']+([e] if e else []))
                        ts.append(trace(g,p))
                    r['traces'][k]=ts
                else:r['traces'][k]=trace(grid(r['events']),p)
    summary={}
    for k in KEYS:
        summary[k]={}
        for group,items in groups.items():
            if group in ('unsupported','negative'):
                outside=[r for r in items if r['reason'] not in ('reverse','inverse_relation')]
                report=dict(rejected=sum(r['plans'][k] is None for r in items),
                    nonreverse_rejected=sum(r['plans'][k] is None for r in outside),nonreverse=len(outside))
            else:
                report=summarize(items,k)
                if group in ['fresh','panel']:report['both']=sum(r['both'][k] for r in items)
                if group in ['middle','pairs'] and k in ('1.1',NAME):
                    report['traces']=sum(r['oracle']==r['traces'][k] for r in items)
            summary[k][group]=report
        print(k,summary[k]['panel'],summary[k]['negative'],[(g,summary[k][g]['total']) for g in ['previous','fresh','standard','pairs','middle']],flush=True)
    effect=paired_effect(groups['panel'],NAME)
    original=jscheck(rows,'revised')
    parity=jscheck(rows)
    print('Difference',effect,'Browser',parity['comparisons'],len(parity['errors']))
    write(OUT/'transfer.json',dict(models=summary,paired=effect,browser=parity,initial_export=original))
    for g,v in groups.items():
        if g in ['middle','pairs']:save('expanded-'+g,v)
        else:write(OUT/f'expanded-{g}.json',v)
    check()

if __name__=='__main__':run()
