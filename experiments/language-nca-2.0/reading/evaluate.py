"""Batch the frozen encoder. Replay the same decision and verification code as the worker."""
from .schema import *
from .train import load_pt
from .model import Reader
import argparse,subprocess,time,torch,concurrent.futures
from collections import defaultdict
from datetime import datetime,timezone
def node(*args):
    subprocess.run(['node','viewer/bench.cjs',*args],cwd=ROOT,check=True)
def inputs(split):
    v=read(RUN/'vocab.json')
    node('inputs',split)
    keys=read(RUN/(split+'-inputs.json'))
    data=defaultdict(list)
    for i,key in enumerate(keys):
        typ,s,p=json.loads(key)
        if typ==1:
            local=words(s)
            phrases=[' '.join(local[j:j+k]) for k in (4,3,2) for j in range(len(local)-k+1)]
            x=[1]+encode(s,v)
            x+=[v[r] for r in phrases if r in v][:max(0,min(6,40-len(x)))]
            if p:x+=([7]+encode(p,v)[-12:])[:max(0,40-len(x))]
        elif typ==2:x=query_input(s,v,p)
        else:x=[3,32+relation(p)]+encode(s,v)
        assert len(x)<=512
        data[((len(x)+7)//8)*8].append((i,x))
    batches=[]
    for n,rows in data.items():
        for j in range(0,len(rows),512):
            ids,x=zip(*rows[j:j+512])
            batches.append((ids,torch.tensor([r+[0]*(n-len(r)) for r in x])))
    return keys,batches
@torch.inference_mode()
def predict(size,folder,keys,batches,device):
    m=Reader(size)
    m.load_state_dict(load_pt(folder/'final.pt'));m.to(device).eval()
    out=[None]*len(keys)
    for ids,x in batches:
        h,mask=m.encode(x.to(device))
        r,a,f,p,t=m.head(h[:,0]).split(HEADS,1)
        score,ix=r.softmax(1).max(1)
        data=torch.cat([ix[:,None],score[:,None],a.argmax(1,True),f.argmax(1,True),
                        p.softmax(1)[:,1:2],t.sigmoid()],1).cpu().tolist()
        for i,y in zip(ids,data):
            kind=keys[i][1]
            out[i]=y[5:] if kind=='1' else (y[4] if kind=='3' else [REL[int(y[0])],y[1],ACT[int(y[2])],REF[int(y[3])]])
    pairs=[(a,r) for a in ACT for r in REL]
    h,mask=m.encode(torch.tensor([plan_input(*k) for k in pairs],device=device))
    t=torch.full((len(pairs),1),6,device=device)
    for _ in range(2):t=torch.cat((t,m.decode(h,mask,t)[:,-1].argmax(1,True)),1)
    frames={a+'|'+r:dict(action=ACT[i-64] if 64<=i<68 else '',relation=REL[j-80] if 80<=j<96 else None,ids=[i,j])
            for (a,r),(_,i,j) in zip(pairs,t.tolist())}
    d=dict(output=dict(zip(keys,out)),frames=frames,rel=REL,
        cells={k.split('.')[0]:v.flatten().tolist() for k,v in m.cells.state_dict().items()})
    (folder/'cache.json').write_text(json.dumps(d,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    write(folder/'frames.json',frames)
def files():
    return {k:sha(ROOT/k) for k in ['viewer/reader.js','viewer/logic.js','viewer/bench.cjs','viewer/audit.cjs','reading/evaluate.py','runs/manifest.json','runs/data/manifest.json','runs/vocab.json']}
def jobs(sizes,seeds):
    return [(s,k,RUN/'main'/f'{s}-{k}') for s in sizes for k in seeds]
def main():
    p=argparse.ArgumentParser()
    p.add_argument('--split',choices=['dev','test'],required=True)
    p.add_argument('--device',default='cuda:0')
    p.add_argument('--all-sizes',action='store_true');p.add_argument('--all-readers',action='store_true')
    p.add_argument('--sizes',nargs='+',default=list(SIZE));p.add_argument('--seeds',type=int,nargs='+',default=SEEDS)
    p.add_argument('--resume',action='store_true')
    a=p.parse_args();torch.set_num_threads(3)
    run=jobs(a.sizes,a.seeds)
    if '10m' in a.sizes and 11 in a.seeds:run.append(('10m',11,RUN/'control'/'10m-11'))
    if a.split=='test':
        lock=read(RUN/'selection.json');assert lock['files']==files()
        for _,_,f in run:assert lock['models'][f.relative_to(RUN).as_posix()]==sha(f/'final.pt')
    data=inputs(a.split)
    def score(folder):
        node('score',a.split,str(folder))
        (folder/'cache.json').unlink()
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        handles=[]
        for s,k,f in run:
            if a.resume and (f/(a.split+'.json')).exists():
                if read(f/(a.split+'-hash.json'))==dict(files=files(),model=sha(f/'final.pt')):continue
            t=time.time();predict(s,f,*data,a.device)
            write(f/(a.split+'-hash.json'),dict(files=files(),model=sha(f/'final.pt')))
            print('Encoded',f.name,round(time.time()-t,2),'s',flush=True)
            handles.append(pool.submit(score,f))
            for h in handles:
                if h.done():h.result()
        for h in handles:h.result()
if __name__=='__main__':main()
