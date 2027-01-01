"""Auditable frozen comparisons on identical original, edited, absent and disputed worlds."""
import argparse,json,hashlib,time,gzip,sys
from pathlib import Path
import torch,numpy as np
from lnca.tokens import ROOT,PERSON,WORDS,I
from lnca.train import digest,report
from lnca.runtime import load,Reader,parse_action,parse_query,exact,demo
from .worlds import PROTOCOL,worlds,reference

def batches(items,n):
    for i in range(0,len(items),n):yield items[i:i+n]
def values(trace):
    return [(v['person'],v['field'],v['value']) for v in trace]
def answer(path):
    return path[-1][-1] if path else 'Unknown'
def model_digest(model):
    h=hashlib.sha256()
    for w in model.state_dict().values():h.update(w.detach().cpu().numpy().tobytes())
    return h.hexdigest()
def bootstrap(scores):
    rng=np.random.default_rng(1883)
    a=np.asarray(scores,dtype=float)
    sims=np.concatenate([rng.choice(a,(250,len(a)),replace=True).mean(1) for _ in range(PROTOCOL['bootstrap']//250)])
    return [round(v,5) for v in np.quantile(sims,[.025,.975])]
def freeze(folder):
    files=[folder/'phase4.pt',ROOT/'data/cache/tokenizer.json',ROOT/'configs/sizes.json',
           *[ROOT/'lnca'/(k+'.py') for k in ('runtime','tasks','tokens','model','grid','store')],ROOT/'eval/protocol.json',ROOT/'eval/worlds.py',ROOT/'eval/score.py']
    return {str(p.relative_to(ROOT)).replace('\\','/'):digest(p) for p in files}
def evaluate(folder,split='validation',device='cpu'):
    torch.set_num_threads(2)
    folder=folder.resolve()
    label=folder.name
    dest=ROOT/'results/memory'/label
    dest.mkdir(parents=True,exist_ok=True)
    before=freeze(folder)
    model=load(folder,device)
    r=Reader(model)
    before['state']=model_digest(model)
    manifest=dest/(split+'-freeze.json')
    if manifest.exists():
        assert json.loads(manifest.read_text())==before,'Use a new result directory for changed code'
    else:report(manifest,before)
    cases=list(worlds(split))
    texts=[];keys={}
    def put(x):
        src,text,reg=x
        key=(src,text,tuple(reg.items()))
        if key not in keys:keys[key]=len(texts);texts.append(x)
        return keys[key]
    refs=[([put(t) for t in w['texts']],put(w['q'])) for w in cases]
    start=time.perf_counter()
    predictions=[op for batch in batches(texts,128) for op in r.interpret(batch)]
    rows=[];decisions=[];plans=[]
    for w,(writes,q) in zip(cases,refs):
        plan=parse_query(predictions[q])
        events=[e for i in writes if (e:=parse_action(texts[i][0],predictions[i]))]
        s=exact(events)
        original=s.digest()
        actual=s.trace(*plan) if plan else []
        assert s.digest()==original
        assert values(actual)==reference(events,plan)
        assert reference(w['events'],w['plan'])==w['path']
        paths=dict(exact=values(actual),gold_writes=reference(w['events'],plan),
                   gold_plan=reference(events,w['plan']),oracle=w['path'])
        questions=w['q'][1]
        row=dict(world=w['world'],variant=w['variant'],depth=w['depth'],question=questions,registry=w['q'][2],
                 transcript=[[t[0],t[1]] for t in w['texts']],writes=events,raw_ops=[predictions[i] for i in writes],
                 events_ok=events==w['events'],plan=predictions[q],plan_ok=plan==w['plan'],before=original,
                 after=s.digest(),expected=w['answer'],paths=paths,sources=[v['sources'] for v in actual])
        rows.append(row);decisions.append(events);plans.append(plan)
    assert model_digest(model)==before['state']
    for i in range(0,len(rows),128):
        sub=rows[i:i+128]
        ev=decisions[i:i+128];qp=plans[i:i+128]
        state=r.write(ev)
        backup=state.clone()
        grid=r.trace(state,qp)
        zero=r.trace(torch.zeros_like(state),qp)
        restarted=r.trace(state,qp,origin=True)
        assert torch.equal(state,backup)
        drafts=r.draft([row['paths']['exact'][-1] if row['paths']['exact'] else ('P0','city','Unknown') for row in sub])
        for k,row in enumerate(sub):
            g=values(grid[k])
            ex=row['paths']['exact']
            row['paths'].update(grid=g,disconnected=values(zero[k]),restart_grid=values(restarted[k]))
            # Full-store fallback only on Unknown. A confident wrong grid value survives.
            row['paths']['combined']=ex if answer(g)=='Unknown' else g
            row['paths']['shuffled']=reference(decisions[(i+k+5)%len(rows)],qp[k])
            row['draft']=r.c.string(drafts[k],{v:k for k,v in row['registry'].items()}) if ex else ''
            row['draft_tokens']=drafts[k]
            row['updates']=16*7*(len(ev[k])+len(g))
            row['first_wrong_grid']=next((j+1 for j,(a,b) in enumerate(zip(g,row['paths']['oracle'])) if a!=b),
                                         None if g==row['paths']['oracle'] else min(len(g),len(row['paths']['oracle']))+1)
    assert before['state']==model_digest(model)
    assert {**freeze(folder),'state':before['state']}==before
    elapsed=time.perf_counter()-start
    def ok(row,mode):return answer(row['paths'][mode])==row['expected']
    def rate(a):return float(np.mean(a))
    def score(group):
        grouped=list(batches(group,5))
        modes={}
        for name in group[0]['paths']:
            pair=[int(ok(g[0],name) and ok(g[1],name)) for g in grouped]
            modes[name]=dict(pair=rate(pair),trace=rate([r['paths'][name]==r['paths']['oracle'] for r in group]),
                **{k:rate([ok(g[j],name) for g in grouped]) for j,k in enumerate(PROTOCOL['variants'])})
        return dict(worlds=len(grouped),event_exact=rate([r['events_ok'] for r in group]),
                    plan_exact=rate([r['plan_ok'] for r in group]),**modes)
    summary=score(rows)
    summary['by_depth']={k:score([r for r in rows if r['depth']==k]) for k in range(1,7)}
    outcomes=lambda mode:[int(ok(g[0],mode) and ok(g[1],mode)) for g in batches(rows,5)]
    summary.update(run=label,split=split,seconds=elapsed,exact_95=bootstrap(outcomes('exact')),grid_95=bootstrap(outcomes('grid')),
             paired_difference_95=bootstrap(np.subtract(outcomes('exact'),outcomes('grid'))),
             draft_copies_value=rate([answer(x['paths']['exact']) in x['draft'] for x in rows if x['variant']=='original' and x['expected']==answer(x['paths']['exact'])]))
    # Matched interventions isolate the corner, injection and elapsed updates.
    sample=[];checks=[]
    for w in cases:
        if w['depth']==2 and w['variant'] in ('original','edited'):sample.append(w)
    ev=[w['events'] for w in sample];plans=[w['plan'] for w in sample]
    for tick in PROTOCOL['ticks']:
        x=r.write(ev,tick)
        for mode in ['far','input','block'] if tick==7 else ['far']:
            t=time.perf_counter()
            paths=r.trace(x,plans,ticks=tick,block=mode=='block',corner=mode)
            checks.append(dict(ticks=tick,mode=mode,n=len(paths),query_seconds=time.perf_counter()-t,
                         correct=sum(answer(values(p))==w['answer'] for p,w in zip(paths,sample)),
                         exact_trace=sum(values(p)==w['path'] for p,w in zip(paths,sample))))
    summary['privileged_grid_probes']=checks
    examples=[]
    for city,disputed in [('Perth',False),('Hobart',False),(None,False),('Perth',True),('Perth',False)]:
        res=demo(r,city,disputed);res.pop('frames')
        examples.append(res)
    assert examples[0]==examples[-1]
    summary['example']=examples
    assert before['state']==model_digest(model)==model_digest(load(folder,'cpu'))
    assert {**freeze(folder),'state':before['state']}==before
    raw=gzip.compress(('\n'.join(json.dumps(x,ensure_ascii=False) for x in rows)+'\n').encode(),mtime=0)
    (dest/(split+'.jsonl.gz')).write_bytes(raw)
    report(dest/(split+'.json'),summary)
    print(label,split,len(rows),'exact',summary['exact'],'grid',summary['grid'],'plan',summary['plan_exact'],flush=True)
    return summary

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('runs',nargs='+')
    p.add_argument('--split',choices=['test','validation'],default='validation')
    p.add_argument('--device',default='cpu')
    opt=p.parse_args()
    for k in opt.runs:evaluate(ROOT/'runs'/k,opt.split,opt.device)
