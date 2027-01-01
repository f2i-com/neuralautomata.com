"""Verify the training pools and full inference code against all supplied checkpoints."""
from pathlib import Path
import csv,hashlib,json
import torch
import numpy as np
from dialogue import Reader,ROOT
from train import Parser,batch,fingerprint
from corpus import VOC
from evaluate import write


def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()


@torch.inference_mode()
def main():
    torch.set_num_threads(2)
    train=batch(61051,32768)
    dev=batch(61052,2048)
    digest,check=fingerprint(train),fingerprint(dev)
    types=set(map(tuple,train[0].tolist()))
    shared=sum(tuple(row) in types for row in dev[0].tolist())
    records=[]
    for seed in range(6):
        p=ROOT/f'runs/seed-{seed}.json'
        data=json.loads(p.read_text())
        assert (data['train_digest'],data['validation_digest'])==(digest,check)
        model=Parser().eval()
        model.load_state_dict({k:torch.tensor(v) for k,v in data['weights'].items()})
        xx,y,a,r=dev
        tags,acts,rels=model(xx)
        v=[((tags.argmax(2)==y)|(y==-100)).all(1),acts.argmax(1)==a,rels.argmax(1)==r]
        scores=[int(val.sum()) for val in v+[torch.stack(v).all(0)]]
        assert scores==data['validation']
        rec=dict(seed=seed,weights=sha(p),steps=1050,params=sum(x.numel() for x in model.parameters()),
                 seconds=data['seconds'],roles=scores[0],act=scores[1],relation=scores[2],exact=scores[3],
                 evaluated=len(xx),paired_memory='')
        if seed:
            net=Reader(seed)
            rec['paired_memory']=sha(ROOT/f'frozen/runs/seed-{seed}.json')
            for i in range(256):
                ids=xx[i][xx[i]!=0].tolist()
                expected=tags[i,:len(ids)].argmax(-1).tolist(),int(acts[i].argmax()),int(rels[i].argmax())
                assert net.classify(ids)==expected
        records.append(rec)
    write('training.csv',records)
    report={'examples':len(train[0]),'train_types':len(types),'train_sha256':digest,'dev_sha256':check,
            'dev_examples':len(dev[0]),'dev_shared_with_training':shared,'vocabulary':len(VOC)}
    print(report)
    (ROOT/'results/pools.json').write_bytes((json.dumps(report,indent=2)+'\n').encode())


if __name__=='__main__':main()
