"""Check training streams, PyTorch export, split overlap and local recurrent inference."""
import hashlib
import json
from collections import Counter
import torch
import numpy as np
from train import ROOT,Text,Cell,textdata,sequences
from language import NAMES,SPEAKERS,examples,encode,normalize
from recall import Network
from study import RESULT,save


def digest(rows):
    return hashlib.sha256(b''.join(x.numpy().tobytes() for x in rows)).hexdigest()


def load(module,state):
    module.load_state_dict({k:torch.tensor(v) for k,v in state.items()})
    return module.eval()


@torch.inference_mode()
def check():
    torch.set_num_threads(2)
    RESULT.mkdir(exist_ok=True)
    x=textdata(72001,16384,0)
    seq=sequences(73001,8192)
    x_hash,seq_hash=digest(x),digest(seq)
    seen=set();patterns=set();records=[]
    for split,(seed,n) in enumerate([(72001,16384),(72002,1200),(72003,2400)]):
        phrases=list(examples(seed,n,split))
        raw=set(normalize(s) for s,*_ in phrases)
        encoded=set(tuple(encode(s)) for s,*_ in phrases)
        assert not (seen&raw)
        records.append(dict(split=['train','dev','test'][split],seed=seed,examples=n,distinct=len(raw),
            roles=[sum(1 for _,_,a,_ in phrases if a==k) for k in range(4)],
            relation_counts=[sum(1 for _,_,_,r in phrases if r==k) for k in range(6)],
            surface_overlap=len(seen&raw),encoded_types=len(encoded),shared_encoded_types=len(patterns&encoded),
            shared_encoded_rows=sum(tuple(encode(s)) in patterns for s,*_ in phrases)))
        seen.update(raw);patterns.update(encoded)
    lang=textdata(72003,2400,2)
    act,src,v,target,labels=sequences(73003,2048)
    audit=[]
    for seed in range(6):
        w=json.loads((ROOT/f'runs/seed-{seed}.json').read_text())
        text=load(Text(),w['text'])
        grid=load(Cell(),w['memory'])
        net=Network(seed)
        assert w['text_digest']==x_hash and w['state_digest']==seq_hash
        torch.testing.assert_close(grid.gates(),torch.tensor(w['gates']),atol=2e-6,rtol=1e-6)
        roles,a,r=text(lang[0])
        roles=roles.argmax(-1)
        y=lang[1]
        good=((roles==y)|(y==-100)).all(1)&(a.argmax(1)==lang[2][:,0])&(r.argmax(1)==lang[2][:,1])
        logits,banks=grid(act,src,v)
        drift=float((banks-target).abs().max())
        delta=float(abs(net.read(banks[:,-1].numpy())-logits.softmax(-1).numpy()).max())
        assert delta<1e-5
        audit.append(dict(seed=seed,text_correct=int(good.sum()),n_text=2400,memory_correct=int(
            (logits.argmax(-1)==labels).sum()),n_memory=2048,bank_drift=drift,reader_error=delta))
    obj=dict(text_hash=x_hash,memory_hash=seq_hash,language=records,memory_test_labels=
             dict(sorted(Counter(labels.tolist()).items())),checkpoints=audit)
    print(records[-1],audit[-1])
    (RESULT/'audit.json').write_bytes((json.dumps(obj,indent=2)+'\n').encode())


if __name__=='__main__':check()
