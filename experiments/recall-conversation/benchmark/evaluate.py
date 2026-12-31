"""Score each reader by following its own predicted links."""
import argparse
import csv
import json
import statistics
import subprocess
import time

from protocol import HERE, SEED, WORLDS, UNKNOWN, generate, stream, peek, cells, summarize, timing
from transformer import Reader, K, QUERY
import torch


def expected(log,q):
    """Independent answer key walks raw events backward, including overwritten keys."""
    p,path=q
    trace=[]
    for f in path:
        p=next((v for i,j,v in reversed(log) if i==p and j==f),UNKNOWN)
        trace.append(p)
        if p==UNKNOWN:
            break
    return trace


def neural(model,records,q):
    p,path=q
    x=torch.tensor([[[0,0,UNKNOWN]]*(K-len(records))+records+[[p,path[0],QUERY]]])
    trace=[]
    for f in path:
        x[0,K,0]=p
        x[0,K,1]=f
        v=int(model(x).argmax())
        trace.append(v)
        if v>=6:
            break
        p=v
    return trace


@torch.inference_mode()
def compare():
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    model=Reader()
    model.load_state_dict(torch.load(HERE/'local.pt',map_location='cpu',weights_only=True))
    model.eval()
    pars=sum(p.numel() for p in model.parameters())
    worlds=generate()
    rec=cells(worlds)
    print('Recall complete',flush=True)
    keys=['recall','temporary','saved','compact','table','windowTable']
    timings={key:[] for key in keys}
    timings['recall']=rec['times']
    rows=[]
    snapshots={'saved':[],'compact':[]}
    for index,(i,name,q,log,current,saved,latest,table) in enumerate(stream(worlds,K)):
        item=dict(world=i,phase=name,person=q[0],path=q[1],target=expected(log,q),
                  recall=rec['outputs'][index])
        measure=name=='filled' and i>1
        assert saved==log[-K:] and len(current)<=K
        if name.startswith('reopened') and index%10==0:
            for key,data in [('saved',saved),('compact',latest)]:
                snapshots[key].append(len(json.dumps(data,separators=(',',':')).encode()))
        window={(p,f):v for p,f,v in saved}
        # All three Transformer variants use the exact same weights and interpreter.
        for key,records in [('table',table),('windowTable',window),('temporary',current),
                            ('saved',saved),('compact',latest)]:
            start=time.perf_counter()
            value=peek(records,q) if isinstance(records,dict) else neural(model,records,q)
            if measure:
                timings[key].append((time.perf_counter()-start)*1000)
            item[key]=value
        assert item['target']==item['table']
        rows.append(item)
    assert len(rows)==len(rec['outputs'])==WORLDS*60
    metrics={k:summarize(rows,k) for k in keys}
    for k in keys:
        print(k,{p:s['trace'] for p,s in metrics[k]['phases'].items()},flush=True)
    report=dict(worldSeed=SEED,worlds=WORLDS,queries=len(rows),weights=dict(Transformer=pars,Recall=19026,table=0),
                runtime=dict(torch=torch.__version__,node=subprocess.check_output(['node','-v'],text=True).strip()),
                training=json.loads((HERE/'training.json').read_text()),
                state=dict(cellBytes=rec['stateBytes'],meanSnapshotBytes=round(statistics.mean(rec['bytes'])),
                           minSnapshotBytes=min(rec['bytes']),maxSnapshotBytes=max(rec['bytes']),
                           rollingRecordLimit=K,compactRecordLimit=30,
                           meanRecordBytes={k:round(statistics.mean(v)) for k,v in snapshots.items()}),
                timing={k:timing(v) for k,v in timings.items()},results=metrics)
    add_grid(worlds,rows,report)


def add_grid(worlds,rows,report):
    g=cells(worlds,'grid')
    assert len(g['outputs'])==len(rows)==report['queries']==WORLDS*60
    for row,trace,case in zip(rows,g['outputs'],stream(worlds,report['state']['rollingRecordLimit']),strict=True):
        i,name,q,log=case[:4]
        assert (row['world'],row['phase'],row['person'],row['path'])==(i,name,*q)
        assert row['target']==expected(log,q)
        row['grid']=trace
    report['results']['grid']=summarize(rows,'grid')
    report['timing']['grid']=timing(g['times'])
    report['state']['grid']=dict(meanSnapshotBytes=round(statistics.mean(g['bytes'])),
                               minSnapshotBytes=min(g['bytes']),maxSnapshotBytes=max(g['bytes']),
                               prototypeScalars=g['prototypeScalars'])
    report['grid']=g['stats']
    print('grid',{p:s['trace'] for p,s in report['results']['grid']['phases'].items()})
    (HERE/'results.json').write_text(json.dumps(report,indent=2)+'\n')
    with (HERE/'traces.csv').open('w',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=rows[0].keys(),lineterminator='\n')
        writer.writeheader()
        for row in rows:
            writer.writerow({k:' '.join(map(str,v)) if isinstance(v,list) else v for k,v in row.items()})


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--grid-only',action='store_true',help='Refresh the grid on the recorded reader run')
    if parser.parse_args().grid_only:
        from verify import read_archive
        rows,report=read_archive()
        assert report['worldSeed']==SEED and report['worlds']==WORLDS
        for engine,summary in report['results'].items():
            assert summarize(rows,engine)==summary
        add_grid(generate(),rows,report)
    else:
        compare()
