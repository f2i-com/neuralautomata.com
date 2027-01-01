"""Replace the structured writes with text, then decode them using the original statement readers."""
import gzip,json,sys
from collections import Counter
import torch
from lnca.io import ROOT,digest,write
from lnca.tasks import surface,say
from lnca.planner import Planner,load_planner
from lnca.runtime import Reader,load,parse_action,exact
from lnca.grid import decode
from freeze import verify
from .worlds import paired,middle
from .score import make,trace,gzip_rows,OUT

WRITERS=['pilot-1M-swapped-11-base']+[f'main-{size}-{arm}-11-base' for size in ('1M','10M') for arm in ('raw','swapped')]
CACHE=ROOT/'fixtures/writers.jsonl.gz'

def text_inputs(rows,codec):
    prompts={}
    for r in rows:
        reg=r['registry']
        name={k:v for v,k in reg.items()}
        r['prompts']=[]
        for i,(_,s,p,f,v) in enumerate(r['events']+r.get('changes',[])[1:2]):
            text=('Correction, ' if i==len(r['events']) else '')+surface(name[p],f,name.get(v,v))
            encoded=tuple(say(codec,s,text,reg))
            r['prompts'].append((s,text,prompts.setdefault(encoded,len(prompts))))
    return [list(x) for x in prompts]

def predict(model,prompts,device):
    return [p for j in range(0,len(prompts),128) for p in decode(model,prompts[j:j+128],device)]

def writers(prompts,mode,device):
    if mode=='--generate':
        records=[]
        for k in WRITERS:
            folder=ROOT.parent/'language-nca-1.0/runs'/k
            m=load(folder,device)
            print('Scoring statements',k,len(prompts),flush=True)
            records.append(dict(model=k,checkpoint=digest(folder/'phase4.pt'),statements=prompts,actions=predict(m,prompts,device)))
        CACHE.write_bytes(gzip.compress((''.join(json.dumps(o,separators=(',',':'))+'\n' for o in records)).encode(),mtime=0))
    with gzip.open(CACHE) as f:
        records=[json.loads(line) for line in f]
    assert [r['model'] for r in records]==WRITERS
    assert all(r['statements']==prompts for r in records)
    if mode!='--replay':
        assert records[0]['actions']==predict(load_planner(device=device).m,prompts,device)
    return records

def run(mode):
    protocol=verify()
    torch.set_num_threads(2)
    device='cuda:0' if torch.cuda.is_available() else 'cpu'
    planner=Planner(load_planner(ROOT/f"weights/{protocol['selection']}.npz"))
    rows=list(paired(protocol))+list(middle())
    plans=planner.infer([(q['question'],q['registry']) for q in rows])
    for r,(p,_) in zip(rows,plans):r['plan']=p
    prompts=text_inputs(rows,planner.r.c)
    summaries={}
    log=[]
    for writer in writers(prompts,mode,device):
        k=writer['model']
        counts=Counter()
        counts['unique_statement_inputs']=len(prompts)
        depths=[0]*6
        prior=None
        for r in rows:
            pair='changes' in r
            events=r['events']
            if pair or events!=prior:
                truth=events+(r['changes'][1:2] if pair else [])
                prior=events
                actions=[parse_action(s,writer['actions'][i]) for s,_,i in r['prompts']]
                counts['presented']+=len(truth)
                counts['correct_writes']+=sum(x==y for x,y in zip(actions,truth,strict=True))
                counts['fully_written_worlds']+=actions==truth
                writes=[e for e in (actions[:-1] if pair else actions) if e]
                g=make(writes)
                db=exact(writes)
            result=trace(g,r['plan'])
            assert result==trace(db,r['plan'])
            if pair:
                updated=make([e for e in actions if e])
                new=trace(updated,r['plan'])
                assert new==trace(exact([e for e in actions if e]),r['plan'])
                good=[result,new]==r['oracle'][:2]
                counts['paired']+=good
                depths[len(r['gold'][1])-1]+=good
            else:
                counts['middle']+=result==r['oracle']
            log.append(dict(model=k,world=r['id'],statements=r['prompts'],plan=r['plan'],
                            before=result,after=new if pair else None))
        summaries[k]=dict(**counts,paired_by_depth=depths,checkpoint=writer['checkpoint'])
        print(k,summaries[k],flush=True)
    write(OUT/'writers.json',dict(cache=digest(CACHE),scores=summaries))
    gzip_rows('writers',log)

if __name__=='__main__':run(sys.argv[1] if len(sys.argv)>1 else '--verify')
