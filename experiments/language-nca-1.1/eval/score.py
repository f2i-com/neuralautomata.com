"""No answers, depths, or memory rows enter either decoder."""
from collections import Counter
import gzip,json,random,sys
import torch
from freeze import verify
from lnca.io import ROOT,write,digest
from lnca.cells import Grid
from lnca.planner import load_planner,Planner,global_plans
from lnca.runtime import exact
from .worlds import blind,paired,middle
OUT=ROOT/'results'

def predict(protocol,rows,device):
    items=[(r['question'],r['registry']) for r in rows]
    ids=['pilot']+[f'{k}-{s}' for k in protocol['primary']+protocol['diagnostic'] for s in protocol['streams']]
    for name in ids:
        reader=load_planner(None if name=='pilot' else ROOT/f'weights/{name}.npz',device=device)
        if name=='pilot' or name.startswith('sequence'):
            guesses=global_plans(reader,items)
        else:
            inferred=Planner(reader).infer(items)
            guesses=[p for p,_ in inferred]
            if name==protocol['selection']:
                for r,(_,tags) in zip(rows,inferred):r['tags']=tags
        for r,guess in zip(rows,guesses,strict=True):
            r.setdefault('predictions',{})[name]=guess
        print(name,'exact plans',sum(g==r['gold'] for g,r in zip(guesses,rows)),len(rows),flush=True)
    return ids

def gzip_rows(name,rows):
    raw=''.join(json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n' for x in rows)
    (OUT/(name+'.jsonl.gz')).write_bytes(gzip.compress(raw.encode(),mtime=0))

def apply(grid,e):
    op,s,p,f,v=e
    if op=='WRITE':grid.write(s,p,f,v)
    elif op=='RETRACT':grid.retract(s,p,f)
    else:raise ValueError(op)

def make(events,rule='learned'):
    g=Grid(rule=rule)
    for e in events:apply(g,e)
    return g

def trace(db,plan):
    path=db.trace(*plan) if plan else []
    for t in path:t['sources'].sort()
    return path

def tally(rows,ids,metric):
    def count(r,k):
        if metric=='plan':return r['predictions'][k]==r['gold']
        return r[metric][k]
    return {k:[sum(count(r,k) for r in rows if len(r['gold'][1])==d) for d in range(1,7)] for k in ids}

def score_pairs(rows,ids,selected):
    for r in rows:
        base=make(r['events'])
        fixed=make(r['events'],'fixed')
        branches=[]
        for e,want in zip(r['changes'],r['oracle'],strict=True):
            g=base.copy()
            f=fixed.copy()
            if e:
                apply(g,e)
                apply(f,e)
            db=exact(r['events']+([e] if e else []))
            assert trace(db,r['gold'])==want==trace(g,r['gold'])==trace(f,r['gold'])
            preds={}
            for k in ids:
                p=r['predictions'][k]
                t=trace(g,p)
                assert t==trace(db,p)==trace(f,p)
                preds[k]=t
            branches.append(preds)
        for metric,indices in [('both',[0,1]),('missing',[2]),('disputed',[3])]:
            r[metric]={k:all(branches[i][k]==r['oracle'][i] for i in indices) for k in ids}
        r['traces']={k:[a[k] for a in branches] for k in ['pilot',selected,'sequence-long-11']}
    return {name:tally(rows,ids,name) for name in ('plan','both','missing','disputed')}

def score_middle(rows,ids,selected):
    groups=[rows[i:i+3] for i in range(0,len(rows),3)]
    counts={k:Counter() for k in ids}
    for triple in groups:
        facts=triple[0]['events']
        assert all(r['events']==facts for r in triple)
        assert len({r['oracle'][-1]['value'] for r in triple}|{triple[0]['shortcut'][-1]['value']})==4
        g=make(facts)
        db=exact(facts)
        for r in triple:
            root,fields=r['gold']
            force=(root,[fields[0],*fields[2:]])
            assert trace(g,force)==r['shortcut']==trace(db,force)
            assert trace(g,r['gold'])==r['oracle']==trace(db,r['gold'])
            r['traces']={}
            for k,p in r['predictions'].items():
                t=trace(g,p)
                assert t==trace(db,p)
                if k in ('pilot',selected,'sequence-long-11'):r['traces'][k]=t
                c=counts[k]
                c['plan']+=p==r['gold']
                c['trace']+=t==r['oracle']
                c['answer']+=bool(t) and t[-1]['value']==r['oracle'][-1]['value']
                c['shortcut_plan']+=p==force
                c['decoy_answer']+=bool(t) and t[-1]['value']==r['shortcut'][-1]['value']
        for k in ids:
            counts[k]['all_three']+=all(r['predictions'][k]==r['gold'] for r in triple)
    return counts

def run(device):
    torch.set_num_threads(2)
    protocol=verify()
    b,p,m=list(blind(protocol)),list(paired(protocol)),list(middle())
    assert [len(x) for x in (b,p,m)]==[72,600,2700]
    ids=predict(protocol,b+p+m,device)
    selected=protocol['selection']
    results=dict(freeze=digest(ROOT/'freeze.json'),selected=selected,counts=dict(blind=len(b),paired=len(p),middle=len(m)),
                 blind=tally(b,ids,'plan'),paired=score_pairs(p,ids,selected),middle=score_middle(m,ids,selected))
    verify()
    write(OUT/'blind.json',b)
    gzip_rows('paired',p)
    gzip_rows('middle',m)
    write(OUT/'depth.json',results)
    for k in ids:print(k,results['blind'][k],results['paired']['both'][k],dict(results['middle'][k]))
    for r in b:
        if r['predictions'][selected]!=r['gold']:print(r['question'],r['gold'],r['predictions'][selected])

if __name__=='__main__':run(sys.argv[1] if len(sys.argv)>1 else ('cuda:0' if torch.cuda.is_available() else 'cpu'))
