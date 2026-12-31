"""Development-only checkpoint interpolation, preserving the initial study."""
from pathlib import Path
import hashlib, json, random, argparse
from collections import defaultdict
import torch
import torch.nn.functional as F
import numpy as np
from adapt import HERE, OLD, Writer, ORDER, Packed, collate, digest, convert, PARENT, SEED
from dialogues import generate
from lessons import corpus

def weights(folder, device):
    spec=json.loads((folder/'writer.json').read_text())
    m=Packed(device,folder/'recall.bin',spec['sha256'])
    return m.tok,dict(zip(ORDER,[m.emb,*[t for layer in m.layers for t in layer],m.final,m.read],strict=True))

def study(tok):
    groups=defaultdict(list)
    def add(k,h,q,a):
        enc=lambda text:tok.encode(text).ids
        x=[1,*enc(q),2];y=[*enc(a),3]
        if len(x)>160 or len(y)>96:return
        for u,v in h[::-1]:
            z=[1,*enc(u),2,*enc(v),3]
            if len(z)+len(x)>160:break
            x=z+x
        groups[k].append((x,y))
    for k,h,q,a in generate('dev'):
        if k in ['person','person_history','link','personal','change_subject','field','reference','updated']:
            add('new/'+k,h,q,a)
    # Fresh earlier-task development examples using the old generator only.
    # Context lengths, unobserved spellings and repeated facts vary.
    r=random.Random(SEED+673)
    for k,h,q,a in corpus(r,True,3500):
        if k in ['uncertain','action','history']:continue
        if r.random()<.65:
            h=[('Can I ask another question?','Of course.'),('Let me look at my notes.','Take your time.')]+h
        add('prior/'+k,h,q,a)
    return groups

@torch.inference_mode()
def score(net,sets,device):
    report={}
    for key,rows in sets.items():
        cnt=0
        for i in range(0,len(rows),96):
            batch=rows[i:i+96]
            x,b,t,y=[torch.from_numpy(d).to(device) for d in collate(batch)]
            pred=net(x,b,t).argmax(dim=-1)
            cnt+=len(batch)-int(torch.unique(b[pred!=y]).numel())
        report[key]=[cnt,len(rows)]
    def macro(group):
        return float(np.mean([x/y for k,(x,y) in report.items() if k.startswith(group+'/')]))
    prior,new=macro('prior'),macro('new')
    return dict(prior=prior,new=new,balanced=(prior+new)/2,counts=report)

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--input',type=Path,required=True)
    ap.add_argument('--out',type=Path,required=True)
    ap.add_argument('--device',default='cpu')
    args=ap.parse_args()
    if args.input.resolve()==args.out.resolve():raise ValueError('Use a new output path')
    root=args.out;root.mkdir(exist_ok=True,parents=True)
    torch.set_num_threads(4)
    torch.backends.cuda.matmul.allow_tf32=False
    device=torch.device(args.device)
    torch.manual_seed(SEED)
    tok,prior=weights(OLD,device)
    _,trained=weights(args.input,device)
    rec=json.loads((args.input/'writer.json').read_text())
    assert digest(OLD/'recall.bin')==PARENT==rec['recipe']['base']
    groups=study(tok)
    net=Writer().to(device).eval()
    scores=[];best=None
    for alpha in (.30,.45,.60,.75,1.):
        state={k:torch.lerp(prior[k],trained[k],alpha).cpu() for k in ORDER}
        # Evaluate the actual exported matrices, including rounding.
        path=root/f'fraction-{int(100*alpha)}.bin'
        convert(state,path)
        net.load_state_dict(state)
        row=dict(alpha=alpha,sha256=digest(path),**score(net,groups,device))
        scores.append(row)
        print(row,flush=True)
        if not best or row['balanced']>best['balanced']:best=row
    data=dict(parent=rec['sha256'],source=digest(Path(__file__)),scores=scores,selected=best['alpha'],
              criterion='Equal average of prior and new exact greedy reply rates. Macro by generated development task. Ties prefer less update.')
    package=root/f"fraction-{int(100*best['alpha'])}.bin"
    (root/'recall.bin').write_bytes(package.read_bytes())
    (root/'writer.json').write_text(json.dumps(dict(rec,sha256=best['sha256'],interpolation=data),indent=2)+'\n')
    print('Selected',best['alpha'],best['sha256'])
if __name__=='__main__':main()
