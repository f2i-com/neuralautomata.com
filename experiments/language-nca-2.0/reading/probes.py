"""Readout diagnostics on one sampled set of local windows per reserved family."""
from .evaluate import *
from .cache import build
from .train import tensors,objectives,batch_at
@torch.inference_mode()
def measure(device):
    lock=read(RUN/'selection.json')
    assert files()==lock['files']
    torch.set_num_threads(3)
    cfg=build('test',read(RUN/'vocab.json'),1000,RUN/'probe.npz')
    data=tensors('probe',device)
    results={}
    for s,k,f in jobs(SIZE,SEEDS)+[('10m',11,RUN/'control/10m-11')]:
        name=f.relative_to(RUN).as_posix()
        assert sha(f/'final.pt')==lock['models'][name]
        model=Reader(s)
        model.load_state_dict(load_pt(f/'final.pt'))
        model.to(device).eval()
        batches=[];spans=[];counts=[]
        for ids in torch.arange(1000,device=device).split(128):
            b=batch_at(data,ids)
            x,sp,rels,y,g,q=b
            batches.append(objectives(model,b)[1])
            h,_=model.encode(x[:,0])
            pred=model.span(h).argmax(2)
            counts.append(((pred==sp)|(sp==-1)).all(1).sum())
            a=(sp>0);r=(pred>0)&(sp!=-1)
            spans.append(torch.stack([a.sum(),r.sum(),((pred==sp)&a).sum()]))
        expected,actual,hit=torch.stack(spans).sum(0).tolist()
        cols=['sentence_types','reference_class','relation','proof','teacher_forced_frame','cell_slot']
        hits=dict(zip(cols,torch.stack(batches).sum(0).tolist()))
        results[name]=dict(hits=hits,n=1000,valid_cells=int((data['y'][:,4]!=-1).sum()),
            role_tokens=dict(expected=expected,predicted=actual,exact=hit,f1=2*hit/(expected+actual)),
            complete_role_sequence=int(torch.stack(counts).sum()))
        print(name,hits)
    write(ROOT/'results'/'probes.json',dict(data=cfg,results=results,scope='Post-lock component diagnostics. One sampled set of windows per family. Grid input uses labelled facts. No end-to-end inference.'))
if __name__=='__main__':measure('cuda:0' if torch.cuda.is_available() else 'cpu')
